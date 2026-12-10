// PROYECTO: Yesos Polo Kukúmita · Ruta: admin/subida-masiva.js (carpeta admin del repo). Se carga DESPUÉS de admin-producto.js.
// «Lote de productos»: eliges hasta MAX_LOTE imágenes de una vez y se van cargando UNA POR UNA en el mismo formulario de «Agregar producto».
// Llenas nombre / precio / etiquetas, presionas «Guardar y continuar» y pasa sola a la siguiente imagen de la lista.
// No guarda nada por su cuenta: usa el guardado normal (guardarProductoAdmin), así que las reglas y los permisos son los mismos.
// Las imágenes que ya guardaste se anotan en este navegador (por nombre de archivo): si recargas la página y eliges la misma carpeta, las omite.
(function () {
    'use strict';

    var MAX_LOTE = 600;
    var LLAVE_GUARDADAS = 'polo_lote_guardadas_v1';

    var cola = [];          // archivos del lote, en orden
    var pos = 0;            // posición actual
    var activo = false;
    var guardadasEnLote = 0;
    var instantanea = null; // lo que se conserva de un producto al siguiente

    function $(id) { return document.getElementById(id); }
    function avisar(t, ms) { if (typeof mostrarToast === 'function') mostrarToast(t, ms || 4000); }

    function leerGuardadas() { try { return JSON.parse(localStorage.getItem(LLAVE_GUARDADAS) || '[]'); } catch (e) { return []; } }
    function anotarGuardada(nombre) {
        try {
            var l = leerGuardadas();
            if (l.indexOf(nombre) === -1) { l.push(nombre); localStorage.setItem(LLAVE_GUARDADAS, JSON.stringify(l)); }
        } catch (e) { }
    }

    function nombreSugerido(archivo) {
        var n = (archivo.name || '').replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').replace(/\s*\(\d+\)\s*$/, '').replace(/\s+/g, ' ').trim();
        if (!n || /^(img|dsc|image|imagen|foto|photo|whatsapp|gemini|screenshot|captura|pxl|\d+)\b/i.test(n)) return '';
        return n.charAt(0).toUpperCase() + n.slice(1);
    }

    // ── Lo que se conserva al pasar al siguiente (opcional): precios, medidas, descripción, etiquetas ──
    function tomarInstantanea() {
        var mantener = $('slMantener');
        if (!mantener || !mantener.checked) return null;
        var campos = {};
        ['inputPrecioOriginal', 'inputPrecioBazar', 'inputAltoProducto', 'inputAnchoProducto', 'inputExistenciaProducto', 'inputDescripcionProducto'].forEach(function (id) {
            var el = $(id); if (el) campos[id] = el.value;
        });
        var chips = Array.prototype.slice.call(document.querySelectorAll('#chipsEtiquetaPrincipal .sap-chip.activo, #chipsEtiquetaEvento .sap-chip.activo, #chipsEtiquetaForma .sap-chip.activo, #chipsTemaPrincipal .sap-chip.activo, #chipsTemaForma .sap-chip.activo'));
        return { campos: campos, chips: chips, sub: (typeof _subEtiquetasProducto !== 'undefined' ? _subEtiquetasProducto.slice() : []) };
    }
    function aplicarInstantanea(s) {
        if (!s) return;
        Object.keys(s.campos).forEach(function (id) { var el = $(id); if (el) el.value = s.campos[id]; });
        s.chips.forEach(function (b) { b.classList.add('activo'); b.setAttribute('aria-pressed', 'true'); });
        try { _subEtiquetasProducto = s.sub.slice(); _renderSubEtiquetas(); } catch (e) { }
        try { _contarAcordeonEtiquetas(); } catch (e) { }
    }

    // ── Pantalla de la barra ──
    function pintar() {
        var elegir = $('slElegir'), panel = $('slPanel');
        if (!elegir || !panel) return;
        elegir.style.display = activo ? 'none' : '';
        panel.style.display = activo ? '' : 'none';
        if (!activo) return;
        var total = cola.length;
        $('slContador').textContent = 'Imagen ' + (pos + 1) + ' de ' + total;
        $('slArchivo').textContent = cola[pos] ? cola[pos].name : '';
        $('slBarra').style.width = Math.round((pos / total) * 100) + '%';
        $('slGuardadas').textContent = guardadasEnLote ? ('✅ ' + guardadasEnLote + ' guardados en este lote') : '';
    }

    function textoBotonGuardar() { return (pos >= cola.length - 1) ? 'Guardar y terminar' : 'Guardar y continuar'; }
    function refrescarBoton() {
        var b = $('btnGuardarProducto');
        if (b && activo && b.textContent !== 'Guardando...' && b.textContent.indexOf('Subiendo') !== 0) b.textContent = textoBotonGuardar();
    }

    // ── Cargar la imagen actual en el formulario ──
    async function cargarActual() {
        if (!activo || !cola[pos]) return;
        pintar();
        var archivo = cola[pos];
        // Reutiliza el mismo camino que al elegir una foto a mano
        await previsualizarImagenProducto({ target: { files: [archivo], value: '' } });
        var nom = $('inputNombreProducto');
        if (nom && !nom.value) {
            nom.value = nombreSugerido(archivo);
            try { _actualizarDuplicados(); } catch (e) { }
        }
        aplicarInstantanea(instantanea);
        try { validarFormularioProducto(); } catch (e) { }
        refrescarBoton();
        var sub = $('submenuAgregarProducto');
        if (sub) sub.scrollTop = 0;
        if (nom) { try { nom.focus({ preventScroll: true }); nom.select(); } catch (e) { } }
    }

    function terminar(mensaje) {
        activo = false; cola = []; pos = 0; instantanea = null;
        var b = $('btnGuardarProducto'); if (b) b.textContent = 'Guardar';
        pintar();
        if (mensaje) avisar(mensaje, 7000);
    }

    // ── Entradas públicas ──
    function elegirArchivos() {
        var u = typeof auth !== 'undefined' ? auth.currentUser : null;
        if (typeof esCorreoAdmin === 'function' && !esCorreoAdmin(u)) return;
        var inp = $('slArchivos');
        if (inp) inp.click();
    }

    async function alElegir(ev) {
        var inp = ev.target;
        var arch = Array.prototype.slice.call(inp.files || []).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name); });
        inp.value = '';
        if (!arch.length) return;
        arch.sort(function (a, b) { return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }); });
        var hechas = leerGuardadas(), omitidas = 0;
        arch = arch.filter(function (f) { if (hechas.indexOf(f.name) !== -1) { omitidas++; return false; } return true; });
        if (arch.length > MAX_LOTE) { avisar('Máximo ' + MAX_LOTE + ' imágenes por lote: tomé las primeras ' + MAX_LOTE + '. El resto lo subes en otro lote.', 6000); arch = arch.slice(0, MAX_LOTE); }
        if (!arch.length) { avisar('Todas esas imágenes ya estaban guardadas (' + omitidas + ').', 5000); return; }
        if (typeof _edicionProducto !== 'undefined' && _edicionProducto) { avisar('Sal del modo edición para subir un lote.'); return; }
        cola = arch; pos = 0; guardadasEnLote = 0; instantanea = null; activo = true;
        if (typeof limpiarFormularioProducto === 'function') limpiarFormularioProducto();
        if (omitidas) avisar('Se omitieron ' + omitidas + ' imágenes que ya habías guardado.', 5000);
        await cargarActual();
    }

    function avanzar() {
        pos++;
        if (pos >= cola.length) { terminar('🎉 Lote terminado: ' + guardadasEnLote + ' productos guardados. Recarga la página en unos segundos para verlos.'); return false; }
        return true;
    }

    // Lo llama admin-producto.js cuando el producto se guardó bien (en lugar de limpiar el formulario)
    async function alGuardar() {
        if (cola[pos]) { anotarGuardada(cola[pos].name); guardadasEnLote++; }
        instantanea = tomarInstantanea();
        limpiarFormularioProducto();
        if (avanzar()) await cargarActual();
    }

    async function saltar() {
        if (!activo) return;
        var u = typeof _guardandoProducto !== 'undefined' && _guardandoProducto;
        if (u) { avisar('Espera a que termine de guardar.'); return; }
        instantanea = tomarInstantanea();
        limpiarFormularioProducto();
        if (avanzar()) await cargarActual();
    }

    function salir() {
        if (typeof _guardandoProducto !== 'undefined' && _guardandoProducto) { avisar('Espera a que termine de guardar.'); return; }
        if (!window.confirm('¿Salir del lote? Lo ya guardado se queda guardado. Si eliges la misma carpeta otra vez, se omitirán esas imágenes.')) return;
        limpiarFormularioProducto();
        terminar('Saliste del lote. Guardados: ' + guardadasEnLote + '.');
    }

    function olvidarGuardadas() {
        if (!window.confirm('¿Borrar la lista de imágenes ya guardadas en este navegador? (Solo afecta a la función de omitir repetidas.)')) return;
        try { localStorage.removeItem(LLAVE_GUARDADAS); } catch (e) { }
        avisar('Lista borrada.');
    }

    function montar() {
        var cuerpo = document.querySelector('#submenuAgregarProducto .sap-cuerpo');
        if (!cuerpo || $('slBarra')) return;
        var caja = document.createElement('div');
        caja.className = 'sl-caja';
        caja.innerHTML =
            '<div id="slElegir" class="sl-elegir">' +
              '<span class="sl-titulo">¿Qué vas a subir?</span>' +
              '<div class="sl-botones">' +
                '<button type="button" class="sl-btn sl-activo" disabled>Un producto</button>' +
                '<button type="button" class="sl-btn" id="slBtnLote">📦 Lote de productos</button>' +
              '</div>' +
              '<p class="sl-nota">Lote: elige hasta ' + MAX_LOTE + ' imágenes y se cargan una por una en este formulario.</p>' +
              '<button type="button" class="sl-link" id="slOlvidar">Borrar lista de ya guardadas</button>' +
            '</div>' +
            '<div id="slPanel" class="sl-panel" style="display:none">' +
              '<div class="sl-fila"><strong id="slContador"></strong><span id="slGuardadas" class="sl-ok"></span></div>' +
              '<div class="sl-pista"><div id="slBarra" class="sl-barra"></div></div>' +
              '<div id="slArchivo" class="sl-archivo"></div>' +
              '<label class="sl-check"><input type="checkbox" id="slMantener" checked> Mantener precios, medidas, descripción y etiquetas del producto anterior</label>' +
              '<div class="sl-botones">' +
                '<button type="button" class="sl-btn" id="slSaltar">Saltar esta imagen</button>' +
                '<button type="button" class="sl-btn sl-peligro" id="slSalir">Salir del lote</button>' +
              '</div>' +
            '</div>' +
            '<input type="file" id="slArchivos" accept="image/*" multiple style="display:none">';
        cuerpo.insertBefore(caja, cuerpo.firstChild);
        $('slBtnLote').addEventListener('click', elegirArchivos);
        $('slArchivos').addEventListener('change', alElegir);
        $('slSaltar').addEventListener('click', saltar);
        $('slSalir').addEventListener('click', salir);
        $('slOlvidar').addEventListener('click', olvidarGuardadas);
        pintar();
    }

    window.SubidaMasiva = { activo: function () { return activo; }, textoBtn: textoBotonGuardar, alGuardar: alGuardar };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();

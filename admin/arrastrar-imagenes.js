// PROYECTO: Yesos Fer Kukúmita · Ruta: admin/arrastrar-imagenes.js (carpeta admin del repo). Se carga DESPUÉS de app.js.
// Arrastrar imágenes desde «Mis archivos» al formulario de «Agregar producto» (igual que en Yesos Polo).
//  · sobre el botón «Agregar imagen» = imagen principal (si ya había una, la reemplaza; se toma solo una foto).
//  · en cualquier otro lugar del formulario: sin imagen principal → la 1ª foto es la principal y las demás quedan como adicionales;
//    con imagen principal → se agregan como fotos adicionales.
(function () {
    'use strict';
    if (window.__ferArrastrarImagenes) return;
    window.__ferArrastrarImagenes = true;

    function sub() { return document.getElementById('submenuAgregarProducto'); }
    function abierto() { var s = sub(); return !!s && s.classList.contains('abierto'); }
    function elemento(e) { var t = e.target; return t && t.nodeType === 1 ? t : (t && t.parentElement) || null; }
    function dentro(e) {
        var s = sub(), t = elemento(e);
        if (!s || !t || !s.contains(t)) return false;
        return !(t.closest && t.closest('.sap-modal-etiqueta.abierto, .panel-nombre-modal, .sl-modal'));   // con un cuadro encima no se suelta nada
    }
    function hayArchivos(e) {
        var t = e.dataTransfer && e.dataTransfer.types;
        return !!t && Array.prototype.indexOf.call(t, 'Files') !== -1;
    }
    function archivosSoltados(dt) {
        var lista = Array.prototype.slice.call((dt && dt.files) || []);
        if (!lista.length && dt && dt.items) {
            Array.prototype.forEach.call(dt.items, function (it) { if (it.kind === 'file') { var f = it.getAsFile(); if (f) lista.push(f); } });
        }
        return lista;
    }
    function soloImagenes(lista) {
        // webp, avif, jfif, heic… a veces llegan sin tipo desde la carpeta: también se reconocen por su extensión
        return lista.filter(function (f) { return /^image\//.test(f.type) || (!f.type && /\.(jpe?g|jfif|png|webp|gif|avif|bmp|heic|heif)$/i.test(f.name || '')); });
    }

    var tMarca = null;
    function marcar(on) {
        var b = document.querySelector('#submenuAgregarProducto .sap-agregar-imagen');
        if (b) b.classList.toggle('sap-arrastrando', on);
        var c = document.querySelector('#submenuAgregarProducto .sap-col-img');
        if (c) c.classList.toggle('sap-arrastrando', on);
    }
    function alArrastrar(e) {
        if (!abierto() || !hayArchivos(e) || !dentro(e)) return;
        e.preventDefault();
        try { e.dataTransfer.dropEffect = 'copy'; } catch (x) { }
        marcar(true);
        clearTimeout(tMarca);
        tMarca = setTimeout(function () { marcar(false); }, 450);   // se apaga solo cuando el archivo sale del formulario
    }
    document.addEventListener('dragenter', alArrastrar, true);
    document.addEventListener('dragover', alArrastrar, true);

    document.addEventListener('drop', async function (e) {
        if (!abierto() || !hayArchivos(e)) return;
        e.preventDefault();                      // soltar fuera de los lugares válidos no debe abrir el archivo en la pestaña (se perdería el formulario)
        if (!dentro(e)) return;
        e.stopPropagation();
        clearTimeout(tMarca); marcar(false);
        try {
            var todos = archivosSoltados(e.dataTransfer), archivos = soloImagenes(todos);
            if (!archivos.length) { mostrarToast(todos.length ? 'Esos archivos no son imágenes. Suelta JPG, PNG, WEBP…' : 'El navegador no recibió ningún archivo. Intenta arrastrarlo otra vez.'); return; }
            if (typeof _procesandoFotosProducto !== 'undefined' && _procesandoFotosProducto) { mostrarToast('Espera a que termine de preparar las fotos.'); return; }
            if (window.SubidaMasiva && window.SubidaMasiva.activo()) { mostrarToast('Estás en un lote: la imagen de este producto viene del lote. Usa «Saltar este producto» o «Salir del lote» para cambiar.', 5000); return; }

            var t = elemento(e);
            var sobreBoton = !!(t && t.closest && t.closest('.sap-agregar-imagen'));
            var hayPrincipal = _hayImagenPrincipal();
            if (sobreBoton || !hayPrincipal) {
                var lista = hayPrincipal ? archivos.slice(0, 1) : archivos;   // reemplazar la principal = una sola foto
                if (hayPrincipal && archivos.length > 1) mostrarToast('Se tomó solo la primera como imagen principal.');
                await previsualizarImagenProducto({ target: { files: lista, value: '' } });
            } else {
                await agregarImagenesExtraProducto({ target: { files: archivos, value: '' } });
            }
        } catch (err) {
            console.error('[fer] error al soltar imágenes:', err);
            mostrarToast('❌ No se pudo agregar la imagen: ' + ((err && err.message) || err));
        }
    }, true);
})();

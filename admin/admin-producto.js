// ══════════════════════════════════════════════════════════════════════════════
// YESOS POLO KUKÚMITA — Agregar producto (solo administradores)
// Se carga DESPUÉS de app.js (usa: auth, esCorreoAdmin, mostrarToast y CONFIG).
//
// Paso 2 (formulario básico): imagen principal (archivo o link de imgbb), nombre, precios,
// medidas, descripción, video, existencia, oferta, más vendido y etiqueta principal.
// Paso 3a: fotos adicionales (galería, hasta 50 imágenes por producto, subidas una por una).
// Paso 3b: editor de imagen (editor-imagen.js): la foto principal pasa por el quitafondos y se
// arma sobre el fondo azul de Polo con título; esa imagen final es la que se sube a imgbb.
// Paso 4a: sub-etiquetas (columna H): "cirio, tazón, stich…".
// Paso 4c: zonas "Etiqueta de evento" (columna M, NUEVA: encabezado "Etiqueta de Evento") y "Etiquetas de forma"
// (se guardan en la columna G junto a la etiqueta principal, que es de donde las lee el filtro de formas de Polo).
// Etiquetas nuevas: botón "Agregar etiqueta nueva" en las zonas principal, evento y forma (ver el bloque al final).
// Paso 4b: configurar (editar) y mover producto, solo administradores. Desde el modal de un producto del
// catálogo de Polo: "⚙️ Editar" abre este mismo formulario con los datos del producto (modo edición) y
// "↕️ Mover" abre un diálogo para cambiar su lugar en la hoja. El servidor (CodePolo.gs) comprueba por nombre
// que la fila siga siendo ese producto; si la hoja cambió, no toca nada.
//
// La seguridad real está en el servidor (CodePolo.gs): vuelve a verificar el idToken de Firebase
// y el correo contra CORREOS_ADMIN. Aquí solo se muestra u oculta el botón.
// ══════════════════════════════════════════════════════════════════════════════

var _imagenProductoSeleccionada = null; // dataURL de la imagen principal final (la arma editor-imagen.js)
var _principalElegida = false;
var _subEtiquetasProducto = [];         // sub-etiquetas elegidas (columna H), en minúsculas y sin repetir
var MAX_SUBETIQUETAS = 15;          // true desde que se elige una foto, aunque el editor aún la esté armando
var _guardandoProducto = false;

// Modo edición (paso 4b)
var _edicionProducto = null;       // null = agregando; { fila, nombre, etiquetasExtra: [], eventosExtra: [], medidasTexto: '' } = editando
var _idxExistenteSel = 0;          // cuál de las imágenes actuales (modo edición) usan los botones "Copiar link" / "Abrir en imgbb"
var _imagenesExistentes = [];      // links de imgbb que el producto ya tiene en la hoja (la 1ª es la principal)
var _filasEditadas = {};           // filas que ya se guardaron en esta sesión (hay que recargar antes de volver a editarlas)
var _catalogoMovido = false;       // true si se movió un producto: los números de fila de la página ya no valen

// Etiquetas nuevas creadas por el administrador (se guardan en el Apps Script y quedan para siempre)
var _etiquetasPersonalizadas = { principal: [], evento: [], forma: [] };   // [{ v: valor, e: emoji, t: texto }]
var _CLAVE_CACHE_ETIQUETAS = 'polo_etiquetas_nuevas_v1';
var _tipoEtiquetaNueva = null;          // 'principal' | 'evento' | 'forma' mientras el diálogo está abierto
var _guardandoEtiquetaNueva = false;
var _emojiEtiquetaEditadoAMano = false;
var _cargandoEtiquetasNuevas = false;
var _etiquetasNuevasCargadas = false;

// Fotos adicionales (galería): la principal es la 1ª imagen del producto; el resto se suben tal cual (reducidas)
var MAX_IMAGENES_PRODUCTO = 50;
var _imagenesExtraProducto = [];   // [{ dataUrl, miniatura }] en el orden en que se subirán
var _procesandoFotosProducto = false;

// ── Botón del perfil: solo visible para administradores ──
function actualizarBotonAgregarProducto() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    var admin = esCorreoAdmin(user);
    var btn = document.getElementById('btnAgregarProducto');
    if (btn) btn.style.display = admin ? 'flex' : 'none';
    if (!admin) cerrarSubmenuAgregarProducto();
    if (admin && typeof _cargarEtiquetasPersonalizadas === 'function') _cargarEtiquetasPersonalizadas();
    if (admin && typeof _cargarAjustesEtiquetas === 'function') _cargarAjustesEtiquetas();
}

(function engancharAuthAgregarProducto() {
    if (typeof auth === 'undefined' || !auth.onAuthStateChanged || typeof esCorreoAdmin !== 'function') {
        setTimeout(engancharAuthAgregarProducto, 300);
        return;
    }
    auth.onAuthStateChanged(function () { actualizarBotonAgregarProducto(); });
    actualizarBotonAgregarProducto();
})();

// ── Abrir / cerrar el formulario ──
function abrirSubmenuAgregarProducto() {
    var user = auth.currentUser;
    if (!esCorreoAdmin(user)) return; // por si acaso; el servidor vuelve a verificar
    var sub = document.getElementById('submenuAgregarProducto');
    if (!sub) return;
    if (_edicionProducto) { limpiarFormularioProducto(); _salirModoEdicion(); } // venía de editar: empezar limpio
    sub.classList.add('abierto');
    sub.scrollTop = 0;
    _llenarSugerenciasSubEtiquetas();
    document.body.style.overflow = 'hidden';
    validarFormularioProducto();
}

function cerrarSubmenuAgregarProducto() {
    var sub = document.getElementById('submenuAgregarProducto');
    if (!sub || !sub.classList.contains('abierto')) return;
    if (_edicionProducto && _guardandoProducto) { mostrarToast('Espera a que termine de guardar.'); return; }
    sub.classList.remove('abierto');
    // Al cerrar una edición sin guardar se descartan los cambios (lo escrito en "Agregar" sí se conserva)
    if (_edicionProducto) { limpiarFormularioProducto(); _salirModoEdicion(); }
    // La pantalla de perfil o el modal del producto siguen abiertos debajo: mantener el scroll de fondo bloqueado
    var perfil = document.getElementById('pantallaPerfil');
    var modalProd = document.getElementById('modalProducto');
    var hayDebajo = (perfil && perfil.classList.contains('activo')) || (modalProd && modalProd.classList.contains('abierto'));
    if (!hayDebajo) document.body.style.overflow = '';
}

// ── Utilidades del formulario ──
function _campoProducto(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
}

function _estadoImagen(txt, error) {
    var e = document.getElementById('sapImagenEstado');
    if (!e) return;
    e.textContent = txt || '';
    e.classList.toggle('error', !!error);
}

function alternarEtiquetaPrincipal(btn) {
    var activo = btn.classList.toggle('activo');
    btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
    validarFormularioProducto();
}

// ── Etiquetas de evento (columna M) y de forma (se guardan en G) ──
function alternarEtiquetaEvento(btn) {
    var activo = btn.classList.toggle('activo');
    btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
}

function alternarEtiquetaForma(btn) {
    var activo = btn.classList.toggle('activo');
    btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
    validarFormularioProducto();
}

// ── Botones desplegables de etiquetas (principal / evento / forma): solo UNA zona abierta a la vez ──
var _ACORDEON_ETIQUETAS = {
    tipo:   { btn: 'btnAcTipo',   panel: 'panelAcTipo',   chips: ['chipsEtiquetaPrincipal', 'chipsEtiquetaForma'] },
    tema:   { btn: 'btnAcTema',   panel: 'panelAcTema',   chips: ['chipsTemaPrincipal', 'chipsTemaForma', 'sapSubEtiquetasLista'] },
    evento: { btn: 'btnAcEvento', panel: 'panelAcEvento', chips: ['chipsEtiquetaEvento'] }
};

// cual = 'tipo' | 'tema' | 'evento' abre esa zona y pliega las demás; null pliega todas
function _mostrarAcordeonEtiquetas(cual) {
    Object.keys(_ACORDEON_ETIQUETAS).forEach(function (k) {
        var z = _ACORDEON_ETIQUETAS[k], b = document.getElementById(z.btn), p = document.getElementById(z.panel);
        if (!b || !p) return;
        p.hidden = (k !== cual);
        p.style.display = (k !== cual) ? 'none' : '';   // plegada pase lo que pase con el CSS
        b.setAttribute('aria-expanded', k === cual ? 'true' : 'false');
    });
}

function alternarAcordeonEtiquetas(cual) {
    var z = _ACORDEON_ETIQUETAS[cual], b = z && document.getElementById(z.btn);
    if (!b) return;
    _mostrarAcordeonEtiquetas(b.getAttribute('aria-expanded') === 'true' ? null : cual);
}

// Cuántas etiquetas hay marcadas en cada zona (también cuenta las que el producto ya tenía en la hoja al editarlo)
function _contarAcordeonEtiquetas() {
    var extras = _edicionProducto ? (_edicionProducto.etiquetasExtra || []).length : 0;
    var nTipo = document.querySelectorAll('#chipsEtiquetaPrincipal .sap-chip.activo, #chipsEtiquetaForma .sap-chip.activo').length + extras;
    var nTemaChips = document.querySelectorAll('#chipsTemaPrincipal .sap-chip.activo, #chipsTemaForma .sap-chip.activo').length;
    var n = {
        tipo: nTipo,
        tema: nTemaChips + _subEtiquetasProducto.length,
        evento: obtenerEtiquetasEvento().length
    };
    var hayTipoGuardable = (obtenerEtiquetasPrincipales().length + obtenerEtiquetasForma().length) > 0;   // el Tipo es obligatorio
    Object.keys(_ACORDEON_ETIQUETAS).forEach(function (k) {
        var bt = document.getElementById(_ACORDEON_ETIQUETAS[k].btn), c = bt && bt.querySelector('.sap-ac-cuenta');
        if (!c) return;
        var falta = (k === 'tipo' && !hayTipoGuardable);
        c.hidden = (n[k] === 0 && !falta);
        c.textContent = falta ? '!' : String(n[k]);
        c.title = falta ? 'Requerido' : '';
        c.classList.toggle('falta', falta);
    });
}

(function engancharAcordeonEtiquetas() {
    var sub = document.getElementById('submenuAgregarProducto');
    if (!sub) { setTimeout(engancharAcordeonEtiquetas, 300); return; }
    var mo = new MutationObserver(function () { _contarAcordeonEtiquetas(); });
    Object.keys(_ACORDEON_ETIQUETAS).forEach(function (k) {
        _ACORDEON_ETIQUETAS[k].chips.forEach(function (id) {
            var g = document.getElementById(id);
            if (g) mo.observe(g, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
        });
    });
    // Cada vez que se abre el formulario empieza con las tres zonas plegadas y los contadores al día
    new MutationObserver(function () { if (sub.classList.contains('abierto')) { _mostrarAcordeonEtiquetas(null); _contarAcordeonEtiquetas(); } })
        .observe(sub, { attributes: true, attributeFilter: ['class'] });
    _mostrarAcordeonEtiquetas(null); _contarAcordeonEtiquetas();
})();

// ── Posición en la hoja (opcional): fila donde se guarda el producto nuevo. Vacío = última fila disponible ──
function ajustarFilaProducto(delta) {
    var el = document.getElementById('inputFilaProducto');
    if (!el) return;
    var actual = parseInt(el.value, 10);
    if (isNaN(actual)) {
        if (delta > 0) el.value = String(FILA_MIN_DESTINO);
    } else {
        var nuevo = actual + delta;
        el.value = nuevo < FILA_MIN_DESTINO ? '' : String(Math.min(FILA_MAX_DESTINO, nuevo));
    }
    actualizarAvisoFilaProducto();
}

function actualizarAvisoFilaProducto() {
    var aviso = document.getElementById('sapFilaAviso');
    if (!aviso) return;
    var texto = _campoProducto('inputFilaProducto'), msg, error = false;
    if (texto === '') {
        msg = 'Vacío: el producto se agrega en la última fila disponible.';
    } else {
        var n = Number(texto), err = _errorFilaDestino(n);
        if (err) { msg = err; error = true; }
        else {
            var ocupante = _productoEnFila(n);
            msg = ocupante
                ? 'La fila ' + n + ' está ocupada por «' + ocupante.nombre + '»: ese producto pasará a la última fila disponible y el nuevo quedará en la fila ' + n + '.'
                : 'La fila ' + n + ' está libre: el producto nuevo se guarda ahí.';
        }
    }
    aviso.textContent = msg;
    aviso.classList.toggle('error', error);
}

function obtenerEtiquetasEvento() {
    var lista = [];
    document.querySelectorAll('#chipsEtiquetaEvento .sap-chip.activo').forEach(function (b) {
        lista.push(b.getAttribute('data-valor'));
    });
    // Al editar: eventos que ya tenía la hoja y que no tienen botón aquí se conservan
    if (_edicionProducto && _edicionProducto.eventosExtra) _edicionProducto.eventosExtra.forEach(function (t) { if (lista.indexOf(t) === -1) lista.push(t); });
    return lista;
}

function obtenerEtiquetasForma() {
    var lista = [];
    document.querySelectorAll('#chipsEtiquetaForma .sap-chip.activo, #chipsTemaForma .sap-chip.activo').forEach(function (b) {
        lista.push(b.getAttribute('data-valor'));
    });
    return lista;
}

// Variantes de escritura que puede tener una forma en la hoja (para marcar su botón al editar)
var _FORMAS_VARIANTES_PRODUCTO = {
    'animales':        ['animal', 'animales'],
    'personajes':      ['personaje', 'personajes'],
    'macetas':         ['maceta', 'macetas'],
    'bases':           ['base', 'bases'],
    'tazones':         ['tazon', 'tazones'],
    'alhajeros':       ['alhajero', 'alhajeros', 'alajero', 'alajeros', 'joyero', 'joyeros'],
    'porta velas':     ['portavela', 'portavelas'],
    'porta inciensos': ['portaincienso', 'portainciensos']
};
function _normalizarFormaProducto(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s_\-]+/g, '');
}
// Devuelve el data-valor del botón de forma que corresponde a la etiqueta, o '' si no es una forma conocida
function _formaDeEtiqueta(t) {
    var n = _normalizarFormaProducto(t);
    for (var k in _FORMAS_VARIANTES_PRODUCTO) {
        if (_FORMAS_VARIANTES_PRODUCTO[k].indexOf(n) !== -1) return k;
    }
    // Formas nuevas creadas por el administrador: su valor es el texto tal cual se guardó en la columna G
    var nuevas = _etiquetasPersonalizadas.forma || [];
    for (var i = 0; i < nuevas.length; i++) {
        if (_normalizarFormaProducto(nuevas[i].v) === n) return nuevas[i].v;
    }
    return '';
}

function obtenerEtiquetasPrincipales() {
    var lista = [];
    document.querySelectorAll('#chipsEtiquetaPrincipal .sap-chip.activo, #chipsTemaPrincipal .sap-chip.activo').forEach(function (b) {
        lista.push(b.getAttribute('data-valor'));
    });
    // Al editar: etiquetas que ya tenía la hoja y que no tienen botón aquí (ej. "arreglo") se conservan
    if (_edicionProducto) _edicionProducto.etiquetasExtra.forEach(function (t) { if (lista.indexOf(t) === -1) lista.push(t); });
    return lista;
}

// Botón Sí/No de En Oferta (columna K) y Más Vendido (columna L)
function alternarToggleProducto(btn) {
    var activo = btn.classList.toggle('activo');
    btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
    var t = btn.querySelector('.sap-toggle-estado');
    if (t) t.textContent = activo ? 'Sí' : 'No';
}

function _toggleProductoActivo(id) {
    var b = document.getElementById(id);
    return !!(b && b.classList.contains('activo'));
}

// ── Texto sobre la imagen (columnas N y O de la hoja): igual que en Velas ──
// El campo siempre arranca con «¡  !» (dos espacios en medio) y el cursor entre ellos. Si se deja así, cuenta como «sin texto».
var _TEXTO_IMG_PLANTILLA = '\u00A1  !';
var _TEXTO_IMG_ESCALA = 0.07;            // tamaño de la letra de la vista previa = 7 % del lado del recuadro
var _fotoOriginalProducto = null;        // la foto elegida, tal cual (para volver a ella si se prueba «Quitar fondo»)

function _normalizarTextoImagen(t) {
    t = String(t || '').replace(/[\r\n\t]+/g, ' ').trim();
    return (t.replace(/\s+/g, '') === '\u00A1!') ? '' : t;
}
function _textoSobreImagenProducto() {
    var el = document.getElementById('inputTextoImagenProducto');
    return _normalizarTextoImagen(el && el.value);
}
function _restablecerTextoImagenProducto() {
    var el = document.getElementById('inputTextoImagenProducto');
    if (el) el.value = _TEXTO_IMG_PLANTILLA;
    var b = document.getElementById('btnMostrarTextoImagenProducto');
    if (b && !b.classList.contains('activo')) alternarToggleProducto(b);
    actualizarTextoSobreImagenProducto();
}
// Una sola línea: parte del tamaño base y lo achica poco a poco si no cabe
function _ajustarTextoPreviaProducto(el, base) {
    el.style.whiteSpace = '';
    el.style.fontSize = base + 'px';
    if (!el.clientWidth) return;
    var tam = base, min = base * 0.6;
    while (el.scrollWidth > el.clientWidth + 0.5 && tam > min) { tam -= 0.5; el.style.fontSize = tam + 'px'; }
    if (el.scrollWidth > el.clientWidth + 0.5) el.style.whiteSpace = 'normal';
}
function actualizarTextoSobreImagenProducto() {
    var t = _textoSobreImagenProducto();
    var mostrar = _toggleProductoActivo('btnMostrarTextoImagenProducto');
    ['sapTextoPreviaSimple', 'sapTextoPreview'].forEach(function (id) {
        var el = document.getElementById(id); if (!el) return;
        var caja = el.parentNode;
        el.textContent = t;
        el.classList.toggle('sap-texto-apagado', !mostrar);
        el.style.display = t ? 'block' : 'none';
        var lado = caja ? caja.clientWidth : 0;
        if (lado && t) _ajustarTextoPreviaProducto(el, lado * _TEXTO_IMG_ESCALA);
    });
}
window.actualizarTextoSobreImagenProducto = actualizarTextoSobreImagenProducto;

// Muestra la vista previa simple (foto tal cual) y el botón opcional solo cuando corresponde
function _sincronizarPreviaProducto() {
    var pf = document.getElementById('previewImagenProducto');
    var ed = document.getElementById('editorImagenProducto');
    var caja = document.getElementById('sapPreviaCaja');
    var btn = document.getElementById('btnQuitarFondoOpcional');
    var hayPrev = !!(pf && pf.style.display !== 'none' && pf.getAttribute('src'));
    var editorAbierto = !!(ed && ed.style.display !== 'none');
    if (caja) caja.style.display = (hayPrev && !editorAbierto) ? '' : 'none';
    if (btn) btn.style.display = (hayPrev && !editorAbierto && _fotoOriginalProducto) ? '' : 'none';
    actualizarTextoSobreImagenProducto();
}
(function _vigilarPreviaProducto() {
    function conectar() {
        var pf = document.getElementById('previewImagenProducto'), ed = document.getElementById('editorImagenProducto');
        if (!pf || typeof MutationObserver !== 'function') return;
        var mo = new MutationObserver(_sincronizarPreviaProducto);
        mo.observe(pf, { attributes: true, attributeFilter: ['style', 'src'] });
        if (ed) mo.observe(ed, { attributes: true, attributeFilter: ['style'] });
        var t = document.getElementById('inputTextoImagenProducto');
        if (t) {
            if (!t.value) t.value = _TEXTO_IMG_PLANTILLA;
            function alCentro() { if (t.value === _TEXTO_IMG_PLANTILLA) { try { t.setSelectionRange(2, 2); } catch (e) {} } }
            t.addEventListener('focus', function () { setTimeout(alCentro, 0); });
            t.addEventListener('click', alCentro);
        }
        window.addEventListener('resize', actualizarTextoSobreImagenProducto);
        document.addEventListener('editorImagenCambio', actualizarTextoSobreImagenProducto);
        actualizarTextoSobreImagenProducto();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();
})();

// Botón opcional: solo si el administrador lo pide se quita el fondo y se arma la imagen sobre el fondo azul de Polo
function usarEditorFondoProducto() {
    if (!_fotoOriginalProducto || !window.editorImagenProducto) return;
    _imagenProductoSeleccionada = null;
    window.editorImagenProducto.cargarFoto(_fotoOriginalProducto).catch(function () {
        _imagenProductoSeleccionada = _fotoOriginalProducto;
        _estadoImagen('No se pudo preparar el editor. Se conserva la foto original.', true);
        validarFormularioProducto();
    });
    _estadoImagen('✂️ Quitando el fondo… puedes volver a la foto original cuando quieras.');
}
// Vuelve a la foto tal cual la elegiste
function usarFotoOriginalProducto() {
    if (!_fotoOriginalProducto) return;
    if (window.editorImagenProducto) window.editorImagenProducto.reset();
    _imagenProductoSeleccionada = _fotoOriginalProducto;
    var pf = document.getElementById('previewImagenProducto');
    if (pf) { pf.src = _fotoOriginalProducto; pf.style.display = 'block'; }
    _estadoImagen('✔ Imagen lista tal cual. Se subirá a imgbb al guardar.');
    _sincronizarPreviaProducto();
    validarFormularioProducto();
}
window.usarEditorFondoProducto = usarEditorFondoProducto;
window.usarFotoOriginalProducto = usarFotoOriginalProducto;

// Botones − / + de la existencia (columna J)
function ajustarExistenciaProducto(delta) {
    var el = document.getElementById('inputExistenciaProducto');
    if (!el) return;
    var actual = parseInt(el.value, 10);
    if (isNaN(actual)) actual = 0;
    var nuevo = Math.min(100000, Math.max(0, actual + delta));
    el.value = (nuevo === 0 && delta < 0) ? '' : String(nuevo);
}

// Botones − / + de las medidas (columna I: alto/ancho)
function ajustarMedidaProducto(idInput, delta) {
    var el = document.getElementById(idInput);
    if (!el) return;
    var actual = parseFloat(el.value);
    if (isNaN(actual)) actual = 0;
    var nuevo = Math.min(1000, Math.max(0, Math.round((actual + delta) * 100) / 100));
    el.value = (nuevo === 0 && delta < 0) ? '' : String(nuevo);
}

// "Guardar" se habilita solo con nombre, precio original, imagen y al menos un Tipo (etiqueta principal o de forma)
function validarFormularioProducto() {
    var hayImagen = _imagenPrincipalLista();
    var ok = _campoProducto('inputNombreProducto') !== '' && _campoProducto('inputPrecioOriginal') !== ''
             && hayImagen && (obtenerEtiquetasPrincipales().length + obtenerEtiquetasForma().length) > 0 && !_guardandoProducto && !_procesandoFotosProducto;
    var btn = document.getElementById('btnGuardarProducto');
    if (btn) btn.disabled = !ok;
}

function limpiarFormularioProducto() {
    ['inputNombreProducto', 'inputPrecioOriginal', 'inputPrecioBazar', 'inputDescripcionProducto',
     'inputUrlImagenProducto', 'inputImagenProducto', 'inputAltoProducto', 'inputAnchoProducto',
     'inputExistenciaProducto', 'inputVideoProducto', 'inputFilaProducto', 'inputSubEtiqueta'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = '';
    });
    _imagenProductoSeleccionada = null;
    _fotoOriginalProducto = null;
    _principalElegida = false;
    if (window.editorImagenProducto) window.editorImagenProducto.reset();
    _restablecerTextoImagenProducto();
    _subEtiquetasProducto = [];
    _renderSubEtiquetas();
    _imagenesExtraProducto = [];
    _imagenesExistentes = [];
    var pf = document.getElementById('previewImagenProducto');
    if (pf) { pf.style.display = 'none'; pf.removeAttribute('src'); }
    var pu = document.getElementById('previewUrlImagenProducto');
    if (pu) { pu.style.display = 'none'; pu.removeAttribute('src'); }
    _estadoUrlImagen('');
    _estadoImagen('');
    _estadoExtrasProducto('');
    _renderExtrasProducto();
    document.querySelectorAll('#chipsEtiquetaPrincipal .sap-chip, #chipsEtiquetaEvento .sap-chip, #chipsEtiquetaForma .sap-chip, #chipsTemaPrincipal .sap-chip, #chipsTemaForma .sap-chip').forEach(function (b) {
        b.classList.remove('activo'); b.setAttribute('aria-pressed', 'false');
    });
    var notaEv = document.getElementById('sapEventosExtraNota');
    if (notaEv) { notaEv.style.display = 'none'; notaEv.textContent = ''; }
    ['btnEnOfertaProducto', 'btnMasVendidoProducto'].forEach(function (id) {
        var b = document.getElementById(id);
        if (!b) return;
        b.classList.remove('activo'); b.setAttribute('aria-pressed', 'false');
        var t = b.querySelector('.sap-toggle-estado'); if (t) t.textContent = 'No';
    });
    actualizarAvisoFilaProducto();
    _contarAcordeonEtiquetas();
    _actualizarDuplicados();
    validarFormularioProducto();
}


// ── Aviso de productos con el mismo nombre (evita publicar duplicados) ──
// Mientras escribes el nombre, debajo del campo aparecen las fotos de los productos del catálogo que ya se llaman igual
// (y, en otro tono, los que empiezan con lo escrito). Solo lee las tarjetas ya cargadas; no cambia nada.
var _MAX_DUPLICADOS = 80;
var _temporizadorDuplicados = null;

function _normalizarNombreDuplicado(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function _asegurarCajaDuplicados() {
    var caja = document.getElementById('sapDuplicados');
    if (caja) return caja;
    var input = document.getElementById('inputNombreProducto');
    if (!input) return null;
    caja = document.createElement('div');
    caja.id = 'sapDuplicados';
    caja.className = 'sap-dup';
    caja.hidden = true;
    caja.innerHTML =
        '<p class="sap-dup-titulo" id="sapDupTitulo"></p>' +
        '<div class="sap-dup-fila">' +
            '<button type="button" class="sap-dup-flecha" id="sapDupIzq" aria-label="Ver anteriores" hidden>‹</button>' +
            '<div class="sap-dup-tira" id="sapDupTira"></div>' +
            '<button type="button" class="sap-dup-flecha" id="sapDupDer" aria-label="Ver más productos">›</button>' +
        '</div>';
    input.insertAdjacentElement('afterend', caja);
    var tira = caja.querySelector('#sapDupTira');
    function paso() { return Math.max(120, Math.round(tira.clientWidth * 0.8)); }
    caja.querySelector('#sapDupIzq').addEventListener('click', function () { tira.scrollBy({ left: -paso(), behavior: 'smooth' }); });
    caja.querySelector('#sapDupDer').addEventListener('click', function () { tira.scrollBy({ left: paso(), behavior: 'smooth' }); });
    tira.addEventListener('scroll', _actualizarFlechasDuplicados, { passive: true });
    return caja;
}

function _actualizarFlechasDuplicados() {
    var tira = document.getElementById('sapDupTira');
    var izq = document.getElementById('sapDupIzq'), der = document.getElementById('sapDupDer');
    if (!tira || !izq || !der) return;
    izq.hidden = tira.scrollLeft < 4;
    der.hidden = tira.scrollLeft + tira.clientWidth >= tira.scrollWidth - 4;
}

function _primeraImagenDeCard(card) {
    try {
        var imgs = JSON.parse(card.getAttribute('data-imagenes') || '[]');
        if (Array.isArray(imgs) && imgs[0]) return String(imgs[0]).trim();
    } catch (e) {}
    var im = card.querySelector('img');
    return im ? (im.getAttribute('src') || '') : '';
}

function _ampliarDuplicado(url, texto) {
    var v = document.createElement('div');
    v.className = 'sap-dup-visor';
    var im = document.createElement('img'); im.src = url; im.alt = texto;
    var p = document.createElement('p'); p.textContent = texto;
    v.appendChild(im); v.appendChild(p);
    v.addEventListener('click', function () { v.remove(); });
    document.body.appendChild(v);
}

function _actualizarDuplicados() {
    var caja = _asegurarCajaDuplicados();
    if (!caja) return;
    var escrito = _normalizarNombreDuplicado(_campoProducto('inputNombreProducto'));
    var tira = document.getElementById('sapDupTira'), titulo = document.getElementById('sapDupTitulo');
    tira.textContent = '';
    if (escrito.length < 2) { caja.hidden = true; return; }

    var propia = _edicionProducto ? String(_edicionProducto.fila) : null;   // al configurar un producto, él mismo no cuenta
    var iguales = [], parecidos = [];
    document.querySelectorAll('#gridProductos .card-dinamica').forEach(function (card) {
        if (card.getAttribute('data-origen-externo')) return;
        var fila = card.getAttribute('data-sheet-row');
        if (propia !== null && fila === propia) return;
        var n = _normalizarNombreDuplicado(card.getAttribute('data-nombre'));
        if (!n) return;
        if (n === escrito) iguales.push(card);
        else if (escrito.length >= 3 && n.indexOf(escrito) === 0) parecidos.push(card);
    });

    caja.hidden = false;
    caja.classList.toggle('libre', iguales.length === 0 && parecidos.length === 0);
    if (!iguales.length && !parecidos.length) {
        titulo.textContent = '✅ No hay productos con este nombre.';
        tira.parentNode.hidden = true;
        return;
    }
    tira.parentNode.hidden = false;
    var partes = [];
    if (iguales.length) partes.push(iguales.length + (iguales.length === 1 ? ' producto con el mismo nombre' : ' productos con el mismo nombre'));
    if (parecidos.length) partes.push(parecidos.length + (parecidos.length === 1 ? ' nombre parecido' : ' nombres parecidos') + ' (borde punteado)');
    titulo.textContent = '⚠️ Ya hay ' + partes.join(' y ') + '. Revisa que no sea un duplicado:';

    iguales.concat(parecidos).slice(0, _MAX_DUPLICADOS).forEach(function (card) {
        var url = _primeraImagenDeCard(card);
        var nombre = card.getAttribute('data-nombre') || '';
        var fila = card.getAttribute('data-sheet-row');
        var precio = card.getAttribute('data-precio-exacto') || card.getAttribute('data-precio') || '';
        var texto = nombre + (fila ? ' · fila ' + fila : '') + (precio ? ' · $' + precio : '');
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sap-dup-item' + (_normalizarNombreDuplicado(nombre) === escrito ? '' : ' parecido');
        b.title = texto;
        b.setAttribute('aria-label', 'Ver ' + texto);
        if (url) {
            var im = document.createElement('img');
            im.src = url; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
            b.appendChild(im);
        } else {
            b.textContent = '🖼️';
        }
        if (fila) { var f = document.createElement('span'); f.textContent = fila; b.appendChild(f); }
        b.addEventListener('click', function () { if (url) _ampliarDuplicado(url, texto); });
        tira.appendChild(b);
    });
    tira.scrollLeft = 0;
    setTimeout(_actualizarFlechasDuplicados, 0);
}

(function engancharDuplicados() {
    var input = document.getElementById('inputNombreProducto');
    if (!input) { setTimeout(engancharDuplicados, 300); return; }
    input.addEventListener('input', function () {
        clearTimeout(_temporizadorDuplicados);
        _temporizadorDuplicados = setTimeout(_actualizarDuplicados, 150);
    });
    // Al abrir el formulario el catálogo ya puede estar cargado: se revisa de nuevo
    var sub = document.getElementById('submenuAgregarProducto');
    if (sub) new MutationObserver(function () { if (sub.classList.contains('abierto')) _actualizarDuplicados(); })
        .observe(sub, { attributes: true, attributeFilter: ['class'] });
})();

// ── Sub-etiquetas (columna H) ──
// Igual que el servidor: minúsculas, sin comas ni barras, espacios simples y máx. 30 letras.
function _normalizarSubEtiqueta(t) {
    return String(t || '').replace(/[|,]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().substring(0, 30);
}

// Sugerencias: las sub-etiquetas que ya usan los productos cargados en el catálogo
function _llenarSugerenciasSubEtiquetas() {
    var dl = document.getElementById('listaSubEtiquetas');
    if (!dl) return;
    var vistas = {}, lista = [];
    document.querySelectorAll('[data-subtags]').forEach(function (el) {
        (el.getAttribute('data-subtags') || '').split('|').forEach(function (t) {
            t = _normalizarSubEtiqueta(t);
            if (t && !vistas[t]) { vistas[t] = true; lista.push(t); }
        });
    });
    lista.sort();
    dl.innerHTML = '';
    lista.forEach(function (t) {
        var o = document.createElement('option'); o.value = t; dl.appendChild(o);
    });
}

function _renderSubEtiquetas() {
    var cont = document.getElementById('sapSubEtiquetasLista');
    if (!cont) return;
    cont.innerHTML = '';
    _subEtiquetasProducto.forEach(function (t, i) {
        var chip = document.createElement('span');
        chip.className = 'sap-subtag';
        var txt = document.createElement('span');
        txt.textContent = t;
        var x = document.createElement('button');
        x.type = 'button';
        x.setAttribute('aria-label', 'Quitar ' + t);
        x.textContent = '✕';
        x.addEventListener('click', function () {
            if (_guardandoProducto) return;
            _subEtiquetasProducto.splice(i, 1);
            _renderSubEtiquetas();
        });
        chip.appendChild(txt); chip.appendChild(x);
        cont.appendChild(chip);
    });
    if (typeof _contarAcordeonEtiquetas === 'function') _contarAcordeonEtiquetas();
}

// Agrega lo escrito en el campo. Acepta varias separadas por coma ("cirio, tazón").
function agregarSubEtiquetaProducto() {
    var input = document.getElementById('inputSubEtiqueta');
    if (!input) return;
    var partes = String(input.value || '').split(',');
    var agregadas = 0, llena = false;
    partes.forEach(function (crudo) {
        var t = _normalizarSubEtiqueta(crudo);
        if (!t || _subEtiquetasProducto.indexOf(t) !== -1) return;
        if (_subEtiquetasProducto.length >= MAX_SUBETIQUETAS) { llena = true; return; }
        _subEtiquetasProducto.push(t); agregadas++;
    });
    if (llena) mostrarToast('Máximo ' + MAX_SUBETIQUETAS + ' sub-etiquetas por producto.');
    input.value = '';
    input._ultimoTexto = '';
    _renderSubEtiquetas();
}

(function engancharCampoSubEtiqueta() {
    var input = document.getElementById('inputSubEtiqueta');
    if (!input) return;
    input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); agregarSubEtiquetaProducto(); }
    });
    // Al elegir una sugerencia de la lista o escribir una coma, se agrega sola
    input.addEventListener('input', function () {
        var v = input.value;
        if (v.indexOf(',') !== -1) { agregarSubEtiquetaProducto(); return; }
        if (_subEtiquetasProducto.length < MAX_SUBETIQUETAS && v.trim() &&
            Array.prototype.some.call(document.querySelectorAll('#listaSubEtiquetas option'), function (o) { return o.value === v; }) &&
            (!input._ultimoTexto || v.length - input._ultimoTexto.length > 1)) {
            agregarSubEtiquetaProducto(); // se eligió una opción completa de la lista
        }
        input._ultimoTexto = v;
    });
})();

// ── Imagen principal: foto del dispositivo ──
// Sin imagen principal se pueden elegir varias (la 1ª es la principal y las demás quedan como adicionales).
// Con imagen principal se elige UNA sola: la nueva principal (las adicionales se conservan).
function elegirImagenProducto() {
    var input = document.getElementById('inputImagenProducto');
    if (!input) return;
    input.multiple = !_hayImagenPrincipal();
    input.click();
}

// ¿Ya se eligió la imagen principal (foto o link de imgbb)?
function _hayImagenPrincipal() {
    return _hayPrincipalNueva() || _imagenesExistentes.length > 0;
}

// ¿Se eligió una imagen principal NUEVA en este formulario (foto o link de imgbb)?
function _hayPrincipalNueva() {
    return _principalElegida || !!_imagenProductoSeleccionada || !!_extraerUrlImgbb(_campoProducto('inputUrlImagenProducto'));
}

// ¿La imagen principal ya está lista para guardarse? (link pegado, imagen del editor ya armada o, al editar, la que ya tenía)
function _imagenPrincipalLista() {
    if (_extraerUrlImgbb(_campoProducto('inputUrlImagenProducto'))) return true;
    if (_principalElegida) return !!_imagenProductoSeleccionada;
    return !!_imagenProductoSeleccionada || _imagenesExistentes.length > 0;
}

// Con imagen principal el botón pasa a "Elegir otra imagen principal"
function _pintarBotonImagen() {
    var t = document.getElementById('sapBtnImagenTitulo');
    var sub = document.getElementById('sapBtnImagenSub');
    if (!t) return;
    var hay = _hayImagenPrincipal();
    var bq = document.getElementById('btnQuitarPrincipal');
    if (bq) bq.style.display = _hayPrincipalNueva() ? '' : 'none';
    t.textContent = hay ? 'Elegir otra imagen principal' : 'Agregar imagen';
    if (sub) sub.textContent = hay
        ? 'Reemplaza la principal; las fotos adicionales se conservan'
        : 'Se reduce y se sube a ImgBB al guardar';
}

// Lee un archivo y lo reduce (JPG). Devuelve { full, mini }; mini solo si se pide maxMini.
function _leerImagenProducto(archivo, maxLado, calidad, maxMini) {
    return new Promise(function (resolve, reject) {
        var lector = new FileReader();
        lector.onerror = function () { reject(new Error('lectura')); };
        lector.onload = function (e) {
            var img = new Image();
            img.onload = function () {
                var reducir = function (lado, cal) {
                    var escala = Math.min(1, lado / Math.max(img.width, img.height));
                    var canvas = document.createElement('canvas');
                    canvas.width = Math.round(img.width * escala);
                    canvas.height = Math.round(img.height * escala);
                    var ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    return canvas.toDataURL('image/jpeg', cal);
                };
                resolve({ full: reducir(maxLado, calidad), mini: maxMini ? reducir(maxMini, 0.7) : '' });
            };
            img.onerror = function () { reject(new Error('imagen')); };
            img.src = e.target.result;
        };
        lector.readAsDataURL(archivo);
    });
}

async function previsualizarImagenProducto(event) {
    var input = event.target;
    var archivos = Array.prototype.slice.call(input.files || []);
    if (!archivos.length) return;
    if (_procesandoFotosProducto) { mostrarToast('Espera a que termine de preparar las fotos.'); input.value = ''; return; }

    // Cupo: lo que ya tiene el producto + las fotos nuevas no puede pasar del máximo
    var principalNueva = !_hayImagenPrincipal(); // la 1ª foto solo suma si no había principal
    var cupo = MAX_IMAGENES_PRODUCTO - _totalImagenesProducto() + (principalNueva ? 0 : 1);
    if (archivos.length > cupo) {
        archivos = archivos.slice(0, Math.max(cupo, 0));
        mostrarToast('Máximo ' + MAX_IMAGENES_PRODUCTO + ' imágenes por producto: solo se tomaron ' + Math.max(cupo, 0) + '.');
        if (!archivos.length) { input.value = ''; return; }
    }

    _procesandoFotosProducto = true;
    validarFormularioProducto();
    _estadoImagen('Preparando la imagen…');
    try {
        // 1ª foto = imagen principal
        var r = await _leerImagenProducto(archivos[0], 1200, 0.9, 0);
        // La foto reemplaza cualquier link pegado (para no subir las dos)
        _limpiarUrlImagen();
        _principalElegida = true;
        // Nada se ejecuta solo: la foto se usa tal cual. Quitar el fondo es opcional (botón «✂️ Quitar fondo»).
        if (window.editorImagenProducto) window.editorImagenProducto.reset();
        _fotoOriginalProducto = r.full;
        _imagenProductoSeleccionada = r.full;
        var pf = document.getElementById('previewImagenProducto');
        if (pf) { pf.src = r.full; pf.style.display = 'block'; }
        _estadoImagen('✔ Imagen lista tal cual. Se subirá a imgbb al guardar. Si quieres, puedes quitar el fondo con el botón de abajo.');
        _sincronizarPreviaProducto();
    } catch (e) {
        _estadoImagen('No se pudo leer esa imagen. Prueba con otra.', true);
        _procesandoFotosProducto = false;
        input.value = '';
        _renderExtrasProducto();
        validarFormularioProducto();
        return;
    }
    // Las demás quedan como fotos adicionales
    try {
        if (archivos.length > 1) await _procesarExtrasProducto(archivos.slice(1));
    } finally {
        _procesandoFotosProducto = false;
    }
    input.value = ''; // permite volver a elegir el mismo archivo
    _renderExtrasProducto();
    validarFormularioProducto();
}

// ── Fotos adicionales (galería) ──
// Imágenes que tendría el producto al guardar: la principal (si hay) + las adicionales
function _totalImagenesProducto() {
    // Una principal nueva reemplaza a la ★ que ya tenía (si la tenía); si no tenía, suma una
    return _imagenesExistentes.length + _imagenesExtraProducto.length + ((_hayPrincipalNueva() && !_imagenesExistentes.length) ? 1 : 0);
}

function _estadoExtrasProducto(t) {
    var e = document.getElementById('sapExtrasEstado');
    if (e) e.textContent = t || '';
}

// Quita la imagen principal que se acaba de elegir (foto o link) para poder elegir otra
function quitarImagenPrincipalProducto() {
    if (_guardandoProducto || _procesandoFotosProducto) return;
    var ed = window.editorImagenProducto;
    if (ed && ed.ocupado()) { mostrarToast('Espera a que termine de quitar el fondo.'); return; }
    if (ed) ed.reset();
    _imagenProductoSeleccionada = null;
    _fotoOriginalProducto = null;
    _principalElegida = false;
    var pf = document.getElementById('previewImagenProducto');
    if (pf) { pf.style.display = 'none'; pf.removeAttribute('src'); }
    _limpiarUrlImagen();
    var inp = document.getElementById('inputImagenProducto'); if (inp) inp.value = '';
    _estadoImagen(_imagenesExtraProducto.length ? 'Imagen principal quitada. Elige otra o usa la ★ de una foto adicional.' : 'Imagen principal quitada.');
    _sincronizarPreviaProducto();
    _renderExtrasProducto();
    validarFormularioProducto();
}
window.quitarImagenPrincipalProducto = quitarImagenPrincipalProducto;

function _miniaturaDeImagen(dataUrl, lado) {
    return new Promise(function (ok) {
        var im = new Image();
        im.onload = function () {
            var k = Math.min(1, lado / Math.max(im.width, im.height));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            ok(c.toDataURL('image/jpeg', 0.7));
        };
        im.onerror = function () { ok(dataUrl); };
        im.src = dataUrl;
    });
}

// ★ en una foto adicional: pasa a ser la principal y la principal actual baja a su lugar en las adicionales
async function hacerPrincipalExtraProducto(i) {
    if (_guardandoProducto || _procesandoFotosProducto) return;
    var item = _imagenesExtraProducto[i];
    if (!item) return;
    var ed = window.editorImagenProducto;
    if (ed && ed.ocupado()) { mostrarToast('Espera a que termine de quitar el fondo.'); return; }
    if (_extraerUrlImgbb(_campoProducto('inputUrlImagenProducto'))) {
        mostrarToast('La principal es un link de imgbb: quítalo primero (o usa «Quitar imagen principal») para pasar esta foto a principal.', 5000);
        return;
    }
    _procesandoFotosProducto = true;
    try {
        var actual = _imagenProductoSeleccionada;   // principal nueva (ya con sus cambios, si los tiene)
        if (actual) {
            var mini = await _miniaturaDeImagen(actual, 160);
            _imagenesExtraProducto[i] = { dataUrl: actual, miniatura: mini };   // la principal baja justo a este lugar
        } else {
            _imagenesExtraProducto.splice(i, 1);                                 // no había principal nueva: solo sube
        }
        if (ed) ed.reset();
        _principalElegida = true;
        _fotoOriginalProducto = item.dataUrl;
        _imagenProductoSeleccionada = item.dataUrl;
        var pf = document.getElementById('previewImagenProducto');
        if (pf) { pf.src = item.dataUrl; pf.style.display = 'block'; }
        _estadoImagen('★ Ahora esta es la imagen principal.' + ((!actual && _imagenesExistentes.length) ? ' Reemplaza a la ★ que ya tenía el producto.' : ''));
    } finally {
        _procesandoFotosProducto = false;
    }
    _sincronizarPreviaProducto();
    _renderExtrasProducto();
    validarFormularioProducto();
}
window.hacerPrincipalExtraProducto = hacerPrincipalExtraProducto;

function _renderExtrasProducto() {
    _pintarBotonImagen();
    _renderExistentesProducto();
    var lista = document.getElementById('sapExtrasLista');
    if (lista) {
        lista.innerHTML = '';
        _imagenesExtraProducto.forEach(function (it, i) {
            var caja = document.createElement('div');
            caja.className = 'sap-extra';
            var img = document.createElement('img');
            img.src = it.miniatura;
            img.alt = 'Foto ' + (i + 2);
            var num = document.createElement('span');
            num.textContent = String(i + 2);
            var quitar = document.createElement('button');
            quitar.type = 'button';
            quitar.setAttribute('aria-label', 'Quitar foto ' + (i + 2));
            quitar.textContent = '✕';
            quitar.addEventListener('click', function () {
                if (_guardandoProducto) return;
                _imagenesExtraProducto.splice(i, 1);
                _renderExtrasProducto();
            });
            var estrella = document.createElement('button');
            estrella.type = 'button';
            estrella.className = 'sap-extra-estrella';
            estrella.title = 'Usar como imagen principal';
            estrella.setAttribute('aria-label', 'Usar la foto ' + (i + 2) + ' como imagen principal');
            estrella.textContent = '★';
            estrella.addEventListener('click', function () { hacerPrincipalExtraProducto(i); });
            caja.appendChild(img); caja.appendChild(num); caja.appendChild(quitar); caja.appendChild(estrella);
            lista.appendChild(caja);
        });
        lista.style.display = _imagenesExtraProducto.length ? 'flex' : 'none';
    }
    var total = _totalImagenesProducto();
    var cont = document.getElementById('sapExtrasContador');
    if (cont) cont.textContent = total + ' / ' + MAX_IMAGENES_PRODUCTO + ' imágenes en el producto' +
        (_imagenesExtraProducto.length ? ' (' + _imagenesExtraProducto.length + ' adicionales por subir)' : '');
    var btn = document.getElementById('btnAgregarExtras');
    if (btn) btn.disabled = total >= MAX_IMAGENES_PRODUCTO;
}

// Procesa (una por una, para no saturar la memoria del celular) las fotos adicionales
async function _procesarExtrasProducto(archivos) {
    var omitidas = 0;
    try {
        for (var i = 0; i < archivos.length; i++) {
            _estadoExtrasProducto('⏳ Preparando fotos… ' + (i + 1) + '/' + archivos.length);
            try {
                var r = await _leerImagenProducto(archivos[i], 1200, 0.85, 160);
                _imagenesExtraProducto.push({ dataUrl: r.full, miniatura: r.mini });
            } catch (e) { omitidas++; }
            _renderExtrasProducto();
        }
    } finally {
        _estadoExtrasProducto(omitidas ? '⚠️ ' + omitidas + ' foto(s) no se pudieron leer y se omitieron.' : '');
    }
}

function elegirImagenesExtraProducto() {
    var input = document.getElementById('inputImagenesExtraProducto');
    if (input) input.click();
}

// "➕ Agregar más fotos": se suman a las adicionales sin tocar la principal
async function agregarImagenesExtraProducto(event) {
    var input = event.target;
    var archivos = Array.prototype.slice.call(input.files || []);
    if (!archivos.length) return;
    if (_procesandoFotosProducto) { mostrarToast('Espera a que termine de preparar las fotos.'); input.value = ''; return; }
    var cupo = MAX_IMAGENES_PRODUCTO - _totalImagenesProducto();
    if (cupo <= 0) {
        mostrarToast('Ya tiene el máximo de ' + MAX_IMAGENES_PRODUCTO + ' imágenes.');
        input.value = '';
        return;
    }
    if (archivos.length > cupo) {
        archivos = archivos.slice(0, cupo);
        mostrarToast('Máximo ' + MAX_IMAGENES_PRODUCTO + ' imágenes por producto: solo se agregaron ' + cupo + '.');
    }
    _procesandoFotosProducto = true;
    validarFormularioProducto();
    try {
        await _procesarExtrasProducto(archivos);
    } finally {
        _procesandoFotosProducto = false;
    }
    input.value = '';
    _renderExtrasProducto();
    validarFormularioProducto();
}

// ── Imagen principal: link directo de imgbb (alternativa al archivo) ──
var _RE_IMGBB_DIRECTO = /https:\/\/i\.ibb\.co\/[^\s,"'<>\[\]()]+/i;

function _extraerUrlImgbb(texto) {
    var m = String(texto || '').match(_RE_IMGBB_DIRECTO);
    return m ? m[0] : '';
}

function _estadoUrlImagen(txt, error) {
    var e = document.getElementById('sapUrlImagenEstado');
    if (!e) return;
    e.textContent = txt || '';
    e.classList.toggle('error', !!error);
}

function _limpiarUrlImagen() {
    var input = document.getElementById('inputUrlImagenProducto');
    if (input) input.value = '';
    var prev = document.getElementById('previewUrlImagenProducto');
    if (prev) { prev.style.display = 'none'; prev.removeAttribute('src'); }
    _estadoUrlImagen('');
}

function alCambiarUrlImagen() {
    var input = document.getElementById('inputUrlImagenProducto');
    var prev = document.getElementById('previewUrlImagenProducto');
    if (!input) return;
    var crudo = input.value.trim();

    if (crudo === '') {
        _estadoUrlImagen('');
        if (prev) { prev.style.display = 'none'; prev.removeAttribute('src'); }
        _renderExtrasProducto();
        validarFormularioProducto();
        return;
    }

    var url = _extraerUrlImgbb(crudo);
    if (!url) {
        if (prev) { prev.style.display = 'none'; prev.removeAttribute('src'); }
        var esPagina = /^https?:\/\/(www\.)?ibb\.co\//i.test(crudo);
        _estadoUrlImagen(esPagina
            ? 'Ese es el link de la página. En imgbb copia el "Enlace directo" (https://i.ibb.co/...).'
            : 'El link debe ser de imgbb y empezar con https://i.ibb.co/', true);
        _renderExtrasProducto();
        validarFormularioProducto();
        return;
    }

    // Si pegó código embed, se deja solo el link limpio
    if (url !== crudo) input.value = url;

    // El link reemplaza cualquier foto elegida del dispositivo (y su edición)
    if (_principalElegida || _imagenProductoSeleccionada) {
        if (window.editorImagenProducto) window.editorImagenProducto.reset();
        _imagenProductoSeleccionada = null;
        _fotoOriginalProducto = null;
        _principalElegida = false;
        var pf = document.getElementById('previewImagenProducto');
        if (pf) { pf.style.display = 'none'; pf.removeAttribute('src'); }
        _estadoImagen('');
    }

    _estadoUrlImagen('Cargando vista previa…');
    if (prev) {
        prev.onload = function () { _estadoUrlImagen('✔ Imagen lista. Se usará este link como imagen principal.'); };
        prev.onerror = function () { prev.style.display = 'none'; _estadoUrlImagen('No se pudo cargar la imagen. Revisa que el link sea correcto.', true); };
        prev.src = url;
        prev.style.display = 'block';
    }
    _renderExtrasProducto();
    validarFormularioProducto();
}

// ── Video de YouTube → link embed (el servidor solo acepta https://www.youtube.com/embed/ID) ──
// Devuelve '' si está vacío, el link embed si es válido o null si no se reconoce.
function _videoAEmbed(texto) {
    var t = String(texto || '').trim();
    if (!t) return '';
    var m = t.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^"'\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    return m ? 'https://www.youtube.com/embed/' + m[1] : null;
}

// ── Comunicación con el Apps Script de Polo ──
async function _postAppsScript(cuerpo) {
    var url = CONFIG.APPS_SCRIPT_URL;
    var respuesta;
    try {
        respuesta = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita preflight CORS con Apps Script
            body: JSON.stringify(cuerpo)
        });
    } catch (e) {
        console.error('[apps script polo] No hubo respuesta:', e);
        var errRed = new Error('No se pudo contactar al servidor. Revisa tu internet y que el Apps Script esté implementado con acceso "Cualquier usuario".');
        errRed.reintentable = true;
        throw errRed;
    }
    var texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch (eJson) {
        console.error('[apps script polo] La respuesta no es JSON (HTTP ' + respuesta.status + '):', texto.slice(0, 600));
        var errJson = new Error('El servidor respondió algo inesperado (HTTP ' + respuesta.status + '). Revisa que CodePolo.gs tenga la última versión implementada.');
        errJson.reintentable = respuesta.status >= 500;
        throw errJson;
    }
}

// Sube las fotos adicionales a imgbb (vía Apps Script), de UNA en una (varias a la vez hacen que imgbb
// responda "forbidden"), y devuelve sus links EN ORDEN. Un solo reintento si fue fallo de red / 5xx.
async function _subirImagenesExtraProducto(idToken, progreso) {
    var items = _imagenesExtraProducto.slice();
    var urls = [];
    for (var i = 0; i < items.length; i++) {
        var intento = 0, url = '';
        while (!url) {
            try {
                var j = await _postAppsScript({
                    idToken: idToken,
                    accion: 'subirImagen',
                    imagenBase64: items[i].dataUrl,
                    nombreArchivo: 'producto_' + Date.now() + '_' + (i + 2) + '.jpg'
                });
                if (j && j.ok && j.url) { url = j.url; break; }
                throw new Error((j && j.error) || 'imgbb no aceptó la foto.'); // motivo claro: reintentar no ayuda
            } catch (e) {
                intento++;
                if (e && e.reintentable && intento < 2) continue;
                throw new Error('Foto ' + (i + 2) + ': ' + (e && e.message ? e.message : 'error desconocido.'));
            }
        }
        urls.push(url);
        if (progreso) progreso(i + 1, items.length);
    }
    return urls;
}

// ── Guardar ──
async function guardarProductoAdmin() {
    if (_guardandoProducto) return;
    var user = auth.currentUser;
    if (!esCorreoAdmin(user)) { mostrarToast('No tienes permisos de administrador.'); return; }

    var nombre = _campoProducto('inputNombreProducto');
    var precioOriginal = _campoProducto('inputPrecioOriginal');
    if (!nombre || precioOriginal === '' || isNaN(Number(precioOriginal)) || Number(precioOriginal) < 0) {
        mostrarToast('Escribe el nombre y un precio original válido.');
        return;
    }
    var etiquetas = obtenerEtiquetasPrincipales();
    if (!etiquetas.length) { mostrarToast('Elige al menos una etiqueta principal.'); return; }
    agregarSubEtiquetaProducto(); // si dejó una sub-etiqueta escrita sin presionar "Agregar", no se pierde

    var urlImagen = _campoProducto('inputUrlImagenProducto');
    if (urlImagen !== '') {
        urlImagen = _extraerUrlImgbb(urlImagen);
        if (!urlImagen) { mostrarToast('El link de la imagen debe ser de imgbb (https://i.ibb.co/...).'); return; }
    }
    if (_principalElegida && !_imagenProductoSeleccionada && !urlImagen) { mostrarToast('Espera a que termine de armarse la imagen principal.'); return; }
    if (!_imagenProductoSeleccionada && !urlImagen && !(_edicionProducto && _imagenesExistentes.length)) { mostrarToast('Agrega la imagen principal del producto.'); return; }

    var precioBazar = _campoProducto('inputPrecioBazar');
    if (precioBazar !== '' && (isNaN(Number(precioBazar)) || Number(precioBazar) < 0)) {
        mostrarToast('El precio de mayoreo no es válido.');
        return;
    }
    var alto = _campoProducto('inputAltoProducto'), ancho = _campoProducto('inputAnchoProducto');
    if ((alto !== '' && (isNaN(Number(alto)) || Number(alto) < 0)) || (ancho !== '' && (isNaN(Number(ancho)) || Number(ancho) < 0))) {
        mostrarToast('Las medidas no son válidas.');
        return;
    }
    var video = _videoAEmbed(_campoProducto('inputVideoProducto'));
    if (video === null) { mostrarToast('El video debe ser un link de YouTube.'); return; }
    var existencia = _campoProducto('inputExistenciaProducto');
    if (existencia !== '' && (isNaN(Number(existencia)) || Number(existencia) < 0)) {
        mostrarToast('La existencia no es válida.');
        return;
    }
    var filaDestino = '', nombreDestino = '';
    if (!_edicionProducto && _campoProducto('inputFilaProducto') !== '') {
        var nFila = Number(_campoProducto('inputFilaProducto')), errFila = _errorFilaDestino(nFila);
        if (errFila) { mostrarToast(errFila); return; }
        filaDestino = nFila;
        var ocup = _productoEnFila(nFila);
        nombreDestino = ocup ? ocup.nombre : '';   // el servidor comprueba que la fila siga así
    }
    if (_procesandoFotosProducto) { mostrarToast('Espera a que termine de preparar las fotos.'); return; }
    var ed = window.editorImagenProducto;
    if (ed && ed.ocupado()) { mostrarToast('Espera a que termine de quitar el fondo.'); return; }
    if (ed && !urlImagen && ed.tituloPendiente()) { mostrarToast('Presiona "Aplicar" para actualizar el título en la imagen.'); return; }
    if (!CONFIG.APPS_SCRIPT_URL) { mostrarToast('Falta configurar APPS_SCRIPT_URL en config.js.'); return; }

    // Modo edición: se actualiza la fila existente en vez de agregar una nueva
    if (_edicionProducto) {
        await _guardarEdicionProducto(user, {
            nombre: nombre, precioOriginal: precioOriginal, precioBazar: precioBazar, alto: alto, ancho: ancho,
            video: video, existencia: existencia, etiquetas: etiquetas, urlImagen: urlImagen
        });
        return;
    }

    var btn = document.getElementById('btnGuardarProducto');
    _guardandoProducto = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }

    try {
        // El idToken prueba, del lado del servidor, quién es realmente el usuario
        var idToken = await user.getIdToken();

        // Fotos adicionales: primero se suben a imgbb (una petición por foto); el guardado solo recibe los links
        var imagenesExtraUrls = [];
        if (_imagenesExtraProducto.length) {
            try {
                imagenesExtraUrls = await _subirImagenesExtraProducto(idToken, function (n, total) {
                    if (btn) btn.textContent = 'Subiendo fotos ' + n + '/' + total + '…';
                });
            } catch (errSub) {
                mostrarToast('❌ ' + (errSub && errSub.message ? errSub.message : 'No se pudieron subir las fotos adicionales.') + ' No se guardó el producto.', 6000);
                return;
            }
            if (btn) btn.textContent = 'Guardando...';
        }

        var resultado = await _postAppsScript({
            idToken: idToken,
            accion: 'agregar',
            textoImagen: _textoSobreImagenProducto(),
            mostrarTextoImagen: _toggleProductoActivo('btnMostrarTextoImagenProducto'),
            nombre: nombre,
            precioOriginal: precioOriginal,
            precioBazar: precioBazar,
            descripcion: _campoProducto('inputDescripcionProducto'),
            etiquetas: etiquetas,
            formas: obtenerEtiquetasForma(),
            eventos: obtenerEtiquetasEvento(),
            subEtiquetas: _subEtiquetasProducto.slice(),
            alto: alto,
            ancho: ancho,
            video: video,
            existencia: existencia,
            enOferta: _toggleProductoActivo('btnEnOfertaProducto'),
            masVendido: _toggleProductoActivo('btnMasVendidoProducto'),
            imagenUrl: urlImagen,
            imagenBase64: urlImagen ? '' : (_imagenProductoSeleccionada || ''),
            imagenesExtra: imagenesExtraUrls,
            filaDestino: filaDestino,
            nombreDestino: filaDestino === '' ? undefined : nombreDestino,
            nombreArchivo: 'producto_' + Date.now() + '.webp'
        });

        if (resultado.ok) {
            // Mesa: la imagen principal (imgbb) del producto nuevo se pone sola en la mesa que corresponde a su precio original
            var avisoMesa = '';
            try {
                if (typeof window.mesaAgregarProductoNuevo === 'function') {
                    avisoMesa = await window.mesaAgregarProductoNuevo({ nombre: nombre, precioOriginal: Number(precioOriginal), etiquetas: etiquetas.concat(obtenerEtiquetasForma()), imagenUrl: resultado.url || urlImagen || '' }) || '';
                }
            } catch (eMesa) { console.warn('[mesa] producto nuevo', eMesa); }
            var avisoDesplazado = resultado.desplazado ? ' «' + resultado.desplazado.nombre + '» pasó a la fila ' + resultado.desplazado.fila + '.' : '';
            mostrarToast('✅ Producto agregado en la fila ' + resultado.fila + ' de la hoja de Polo.' + avisoDesplazado + ' Recarga la página en unos segundos para verlo.' + avisoMesa, 8000);
            // Lote de productos: pasa solo a la siguiente imagen de la lista (ver admin/subida-masiva.js)
            if (window.SubidaMasiva && window.SubidaMasiva.activo()) await window.SubidaMasiva.alGuardar(); else limpiarFormularioProducto();
            // Se queda en «Agregar producto» para poder seguir agregando: solo regresa al inicio del formulario
            var _sub = document.getElementById('submenuAgregarProducto');
            if (_sub) { _sub.scrollTop = 0; var _cuerpo = _sub.querySelector('.sap-cuerpo'); if (_cuerpo && _cuerpo.scrollTo) _cuerpo.scrollTo(0, 0); }
            var _nom = document.getElementById('inputNombreProducto');
            if (_nom) { try { _nom.focus({ preventScroll: true }); } catch (e) {} }
        } else {
            mostrarToast('❌ ' + (resultado.error || 'No se pudo guardar el producto.'), 6000);
        }
    } catch (err) {
        console.error('[guardar producto polo]', err);
        mostrarToast('❌ Error al guardar: ' + (err && err.message ? err.message : 'conexión'), 6000);
    } finally {
        _guardandoProducto = false;
        if (btn) btn.textContent = _textoBtnGuardar();
        validarFormularioProducto();
    }
}


// ══════════════════════════════════════════════════════════════════════════════
// PASO 4b — CONFIGURAR (EDITAR) Y MOVER PRODUCTO
// ══════════════════════════════════════════════════════════════════════════════

function _textoBtnGuardar() { return _edicionProducto ? 'Guardar cambios' : ((window.SubidaMasiva && window.SubidaMasiva.activo()) ? window.SubidaMasiva.textoBtn() : 'Guardar'); }

// Avisa (y devuelve true) si la página ya no tiene filas confiables hasta recargar
function _adminBloqueado(fila) {
    if (_catalogoMovido) {
        mostrarToast('Moviste un producto: recarga la página antes de seguir (los números de fila cambiaron).', 5000);
        return true;
    }
    if (fila && _filasEditadas[fila]) {
        mostrarToast('Ya guardaste cambios en este producto. Recarga la página para ver los datos nuevos antes de volver a editarlo.', 5000);
        return true;
    }
    return false;
}

// Tras editar o mover: la copia guardada del catálogo (caché de 3 min) ya no sirve
function _limpiarCacheCatalogo() {
    try {
        Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('kukumita_csv') === 0) sessionStorage.removeItem(k); });
    } catch (e) {}
}

// Título y textos del formulario según agregue o edite
function _pintarModoEdicion() {
    var editando = !!_edicionProducto;
    var t = document.getElementById('sapTitulo');
    if (t) t.textContent = editando ? 'Configurar producto' : 'Agregar producto';
    var g = document.getElementById('btnGuardarProducto');
    if (g && !_guardandoProducto) g.textContent = _textoBtnGuardar();
    var bloque = document.getElementById('sapExistentesBloque');
    if (bloque) bloque.style.display = (editando && _imagenesExistentes.length) ? '' : 'none';
    var bFila = document.getElementById('sapFilaBloque');   // al configurar un producto la posición se cambia con el botón «Mover»
    if (bFila) bFila.style.display = editando ? 'none' : '';
    var notaE = document.getElementById('sapEtiquetasExtraNota');
    if (notaE) {
        var extra = editando ? _edicionProducto.etiquetasExtra : [];
        notaE.style.display = extra.length ? '' : 'none';
        notaE.textContent = extra.length ? 'Además conserva estas etiquetas que ya tenía en la hoja: ' + extra.join(', ') + '.' : '';
    }
    var notaM = document.getElementById('sapMedidasTextoNota');
    if (notaM) {
        var mt = editando ? _edicionProducto.medidasTexto : '';
        notaM.style.display = mt ? '' : 'none';
        notaM.textContent = mt ? 'En la hoja las medidas dicen «' + mt + '». Déjalas vacías aquí para conservarlas tal cual, o llena alto/ancho para reemplazarlas.' : '';
    }
}

function _salirModoEdicion() {
    _edicionProducto = null;
    _imagenesExistentes = [];
    _pintarModoEdicion();
    _renderExtrasProducto();
    validarFormularioProducto();
}

// Miniaturas de las imágenes que el producto ya tiene (modo edición)
function _renderExistentesProducto() {
    var lista = document.getElementById('sapExistentesLista');
    var bloque = document.getElementById('sapExistentesBloque');
    if (bloque) bloque.style.display = (_edicionProducto && _imagenesExistentes.length) ? '' : 'none';
    if (!lista) return;
    lista.innerHTML = '';
    var reemplazada = _hayPrincipalNueva();
    _imagenesExistentes.forEach(function (url, i) {
        var caja = document.createElement('div');
        caja.className = 'sap-extra' + ((i === 0 && reemplazada) ? ' reemplazada' : '');
        var img = document.createElement('img');
        img.src = url;
        img.alt = i === 0 ? 'Imagen principal' : 'Foto ' + (i + 1);
        img.loading = 'lazy';
        var num = document.createElement('span');
        num.textContent = i === 0 ? '★' : String(i + 1);
        var quitar = document.createElement('button');
        quitar.type = 'button';
        quitar.setAttribute('aria-label', 'Quitar imagen ' + (i + 1));
        quitar.textContent = '✕';
        quitar.addEventListener('click', function () {
            if (_guardandoProducto) return;
            _imagenesExistentes.splice(i, 1);
            if (i < _idxExistenteSel) _idxExistenteSel--;
            _renderExtrasProducto();
            validarFormularioProducto();
        });
        caja.appendChild(img); caja.appendChild(num); caja.appendChild(quitar);
        // Tocar una miniatura la elige para los botones de imgbb (borde rosa)
        if (i === _idxExistenteSel) caja.style.borderColor = '#e8607a';
        caja.style.cursor = 'pointer';
        caja.addEventListener('click', function (ev) {
            if (ev.target === quitar) return;
            _idxExistenteSel = i;
            _renderExistentesProducto();
        });
        lista.appendChild(caja);
    });
    _renderAccionesImgbb(bloque, lista);
}

// ── Botones de imgbb (solo administradores) ──
// Viven dentro de "Imágenes actuales del producto", que solo aparece al abrir "⚙️ Editar" (botón que ya es solo
// para administradores). Actúan sobre la miniatura elegida (por defecto la principal ★).
// Un link directo https://i.ibb.co/ID/nombre.ext corresponde a la página https://ibb.co/ID.
function _urlImgbbSeleccionada() {
    if (!_imagenesExistentes.length) return '';
    if (_idxExistenteSel >= _imagenesExistentes.length) _idxExistenteSel = _imagenesExistentes.length - 1;
    if (_idxExistenteSel < 0) _idxExistenteSel = 0;
    return String(_imagenesExistentes[_idxExistenteSel] || '').trim();
}
function _paginaImgbbDe(url) {
    var m = String(url || '').match(/^https?:\/\/i\.ibb\.co\/([A-Za-z0-9]+)\//i);
    return m ? 'https://ibb.co/' + m[1] : '';
}
function _copiarTextoAdmin(texto, okMsg) {
    function fallback() {
        var ta = document.createElement('textarea');
        ta.value = texto;
        ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        mostrarToast(ok ? okMsg : 'No se pudo copiar. Copia el link a mano: ' + texto, ok ? undefined : 8000);
    }
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(texto).then(function () { mostrarToast(okMsg); }).catch(fallback);
    } else fallback();
}
function copiarLinkImgbbProducto() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) return; // por si acaso
    var url = _urlImgbbSeleccionada();
    if (!url) { mostrarToast('Este producto no tiene imágenes.'); return; }
    _copiarTextoAdmin(url, '✅ Link de la imagen copiado.');
}
function abrirImgbbProducto() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) return; // por si acaso
    var pagina = _paginaImgbbDe(_urlImgbbSeleccionada());
    if (!pagina) { mostrarToast('Esta imagen no está en imgbb (no es un link https://i.ibb.co/...).'); return; }
    window.open(pagina, '_blank', 'noopener');
}
function _renderAccionesImgbb(bloque, lista) {
    if (!bloque || !lista) return;
    var cont = document.getElementById('sapImgbbAcciones');
    if (!cont) {
        cont = document.createElement('div');
        cont.id = 'sapImgbbAcciones';
        cont.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:10px;';
        cont.innerHTML =
            '<p class="sap-nota" id="sapImgbbNota"></p>' +
            '<div class="panel-nombre-acciones" style="justify-content:flex-start;margin-top:0;">' +
                '<button type="button" class="panel-nombre-btn cancelar" id="btnCopiarLinkImgbb">📋 Copiar link de imgbb</button>' +
                '<button type="button" class="panel-nombre-btn cancelar" id="btnAbrirImgbb">🔗 Abrir en imgbb</button>' +
            '</div>';
        lista.insertAdjacentElement('afterend', cont);
        document.getElementById('btnCopiarLinkImgbb').addEventListener('click', copiarLinkImgbbProducto);
        document.getElementById('btnAbrirImgbb').addEventListener('click', abrirImgbbProducto);
    }
    var url = _urlImgbbSeleccionada();
    var nota = document.getElementById('sapImgbbNota');
    if (nota) nota.textContent = 'Los botones de abajo usan la imagen ' + (_idxExistenteSel === 0 ? 'principal (★)' : 'nº ' + (_idxExistenteSel + 1)) + '. Toca otra miniatura para cambiarla.';
    var b = document.getElementById('btnAbrirImgbb');
    if (b) { b.disabled = !_paginaImgbbDe(url); b.title = b.disabled ? 'Esta imagen no es de imgbb' : 'Abrir la imagen en la página de imgbb'; }
}

// "12/8" → alto 12, ancho 8. Texto que no tiene ese formato (ej. "20 cm") se conserva aparte.
function _separarMedidasProducto(txt) {
    var m = String(txt || '').trim();
    if (!m) return { alto: '', ancho: '', texto: '' };
    var mm = m.match(/^(\d+(?:\.\d+)?)?\s*\/\s*(\d+(?:\.\d+)?)?$/);
    if (mm) return { alto: mm[1] || '', ancho: mm[2] || '', texto: '' };
    return { alto: '', ancho: '', texto: m };
}

function _atributoCard(card, nombre) { return card.getAttribute(nombre) || ''; }

// Abre el formulario con los datos del producto que está abierto en el modal
function abrirSubmenuEditarProducto() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) return; // por si acaso; el servidor vuelve a verificar
    var datos = (typeof _datosProductoEliminable === 'function') ? _datosProductoEliminable() : null;
    var card = window._cardModalActual;
    if (!datos || !card) { mostrarToast('Este producto no se puede editar desde aquí.'); return; }
    if (_adminBloqueado(datos.fila)) return;
    if (!CONFIG.APPS_SCRIPT_URL) { mostrarToast('Falta configurar APPS_SCRIPT_URL en config.js.'); return; }

    limpiarFormularioProducto(); // parte de un formulario limpio (descarta lo que hubiera escrito en "Agregar")

    // ── Datos de la tarjeta ──
    var imgs = [];
    try { imgs = JSON.parse(_atributoCard(card, 'data-imagenes') || '[]'); } catch (e) { imgs = []; }
    imgs = (Array.isArray(imgs) ? imgs : []).map(function (u) { return String(u).trim(); }).filter(Boolean);

    var tipos = _atributoCard(card, 'data-tipos').split('|').map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean);
    var chips = {};
    document.querySelectorAll('#chipsEtiquetaPrincipal .sap-chip, #chipsTemaPrincipal .sap-chip').forEach(function (b) { chips[b.getAttribute('data-valor')] = b; });
    var extra = [];
    var chipsForma = {};
    document.querySelectorAll('#chipsEtiquetaForma .sap-chip, #chipsTemaForma .sap-chip').forEach(function (b) { chipsForma[b.getAttribute('data-valor')] = b; });
    tipos.forEach(function (t) {
        var forma = _formaDeEtiqueta(t);
        if (chips[t]) { chips[t].classList.add('activo'); chips[t].setAttribute('aria-pressed', 'true'); }
        else if (forma && chipsForma[forma]) { chipsForma[forma].classList.add('activo'); chipsForma[forma].setAttribute('aria-pressed', 'true'); }
        else if (extra.indexOf(t) === -1) extra.push(t);
    });

    // Eventos (columna M → data-evento, separados por espacio)
    var chipsEvento = {};
    document.querySelectorAll('#chipsEtiquetaEvento .sap-chip').forEach(function (b) { chipsEvento[b.getAttribute('data-valor')] = b; });
    var eventosExtra = [];
    _atributoCard(card, 'data-evento').split(/\s+/).forEach(function (e) {
        e = e.trim().toLowerCase();
        if (!e || e === 'sin' || e === 'evento') return;
        if (chipsEvento[e]) { chipsEvento[e].classList.add('activo'); chipsEvento[e].setAttribute('aria-pressed', 'true'); }
        else if (eventosExtra.indexOf(e) === -1) eventosExtra.push(e);
    });
    var notaEv = document.getElementById('sapEventosExtraNota');
    if (notaEv) {
        notaEv.textContent = eventosExtra.length ? 'Este producto también tiene (se conservan al guardar): ' + eventosExtra.join(', ') : '';
        notaEv.style.display = eventosExtra.length ? '' : 'none';
    }

    var med = _separarMedidasProducto(_atributoCard(card, 'data-alto'));
    _edicionProducto = { fila: datos.fila, nombre: datos.nombre, etiquetasExtra: extra, eventosExtra: eventosExtra, medidasTexto: med.texto, precioOriginal: parseFloat(_atributoCard(card, 'data-precio-exacto') || _atributoCard(card, 'data-precio')), imagenPrincipal: (imgs && imgs[0]) || '' };
    _imagenesExistentes = imgs;
    _idxExistenteSel = 0;

    function poner(id, v) { var el = document.getElementById(id); if (el) el.value = v; }
    poner('inputNombreProducto', datos.nombre);
    _actualizarDuplicados();
    poner('inputPrecioOriginal', _atributoCard(card, 'data-precio-exacto') || _atributoCard(card, 'data-precio'));
    poner('inputPrecioBazar', _atributoCard(card, 'data-precio-bazar-exacto') || _atributoCard(card, 'data-precio-bazar'));
    poner('inputDescripcionProducto', _atributoCard(card, 'data-descripcion'));
    poner('inputAltoProducto', med.alto);
    poner('inputAnchoProducto', med.ancho);
    poner('inputVideoProducto', _atributoCard(card, 'data-video'));
    poner('inputTextoImagenProducto', _atributoCard(card, 'data-texto-imagen') || _TEXTO_IMG_PLANTILLA);
    var _bTxt = document.getElementById('btnMostrarTextoImagenProducto');
    if (_bTxt && _bTxt.classList.contains('activo') === (_atributoCard(card, 'data-mostrar-texto-imagen') === '0')) alternarToggleProducto(_bTxt);
    actualizarTextoSobreImagenProducto();
    var ex = parseInt(_atributoCard(card, 'data-existencia'), 10);
    poner('inputExistenciaProducto', (isFinite(ex) && ex > 0) ? String(ex) : '');

    [['btnEnOfertaProducto', 'data-oferta'], ['btnMasVendidoProducto', 'data-mas-vendido']].forEach(function (par) {
        var b = document.getElementById(par[0]);
        if (b && _atributoCard(card, par[1]) === '1') {
            b.classList.add('activo'); b.setAttribute('aria-pressed', 'true');
            var t = b.querySelector('.sap-toggle-estado'); if (t) t.textContent = 'Sí';
        }
    });

    _subEtiquetasProducto = [];
    _atributoCard(card, 'data-subtags').split('|').forEach(function (t) {
        t = _normalizarSubEtiqueta(t);
        if (t && _subEtiquetasProducto.indexOf(t) === -1 && _subEtiquetasProducto.length < MAX_SUBETIQUETAS) _subEtiquetasProducto.push(t);
    });
    _renderSubEtiquetas();

    _pintarModoEdicion();
    _renderExtrasProducto();
    _estadoImagen(imgs.length ? 'Estas son las imágenes actuales. Si no eliges otra imagen principal, se conserva la ★.' : '');

    var sub = document.getElementById('submenuAgregarProducto');
    if (!sub) return;
    sub.classList.add('abierto');
    sub.scrollTop = 0;
    _llenarSugerenciasSubEtiquetas();
    document.body.style.overflow = 'hidden';
    validarFormularioProducto();
}

// Sube UNA imagen a imgbb (vía Apps Script) con un reintento si fue fallo de red / 5xx. Devuelve el link.
async function _subirUnaImagenProducto(idToken, dataUrl, nombreArchivo, etiqueta) {
    var intento = 0;
    while (true) {
        try {
            var j = await _postAppsScript({ idToken: idToken, accion: 'subirImagen', imagenBase64: dataUrl, nombreArchivo: nombreArchivo });
            if (j && j.ok && j.url) return j.url;
            throw new Error((j && j.error) || 'imgbb no aceptó la imagen.');
        } catch (e) {
            intento++;
            if (e && e.reintentable && intento < 2) continue;
            throw new Error(etiqueta + ': ' + (e && e.message ? e.message : 'error desconocido.'));
        }
    }
}

// Guarda los cambios de un producto existente
async function _guardarEdicionProducto(user, v) {
    var edicion = _edicionProducto;
    if (!edicion) return;
    var btn = document.getElementById('btnGuardarProducto');
    _guardandoProducto = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }

    try {
        var idToken = await user.getIdToken(true); // token recién renovado: evita "sesión expirada"

        // 1) Imagen principal nueva: link pegado o imagen armada en el editor (se sube a imgbb)
        var principalNueva = '';
        if (v.urlImagen) {
            principalNueva = v.urlImagen;
        } else if (_imagenProductoSeleccionada) {
            if (btn) btn.textContent = 'Subiendo imagen principal…';
            try {
                principalNueva = await _subirUnaImagenProducto(idToken, _imagenProductoSeleccionada, 'producto_' + Date.now() + '.webp', 'Imagen principal');
            } catch (errP) {
                mostrarToast('❌ ' + errP.message + ' No se guardó nada.', 6000);
                return;
            }
        }

        // 2) Fotos adicionales nuevas (una por una)
        var extrasUrls = [];
        if (_imagenesExtraProducto.length) {
            try {
                extrasUrls = await _subirImagenesExtraProducto(idToken, function (n, total) {
                    if (btn) btn.textContent = 'Subiendo fotos ' + n + '/' + total + '…';
                });
            } catch (errSub) {
                mostrarToast('❌ ' + (errSub && errSub.message ? errSub.message : 'No se pudieron subir las fotos adicionales.') + ' No se guardó nada.', 6000);
                return;
            }
        }
        if (btn) btn.textContent = 'Guardando...';

        // 3) Lista final: la principal nueva reemplaza a la ★ actual; las demás actuales se conservan; luego las nuevas
        var imagenes = principalNueva
            ? [principalNueva].concat(_imagenesExistentes.slice(1))
            : _imagenesExistentes.slice();
        imagenes = imagenes.concat(extrasUrls);
        if (!imagenes.length) { mostrarToast('El producto necesita al menos una imagen.'); return; }
        if (imagenes.length > MAX_IMAGENES_PRODUCTO) { mostrarToast('Máximo ' + MAX_IMAGENES_PRODUCTO + ' imágenes por producto.'); return; }

        var resultado = await _postAppsScript({
            idToken: idToken,
            accion: 'editar',
            textoImagen: _textoSobreImagenProducto(),
            mostrarTextoImagen: _toggleProductoActivo('btnMostrarTextoImagenProducto'),
            fila: edicion.fila,
            nombreOriginal: edicion.nombre, // el servidor comprueba que la fila siga siendo este producto
            nombre: v.nombre,
            precioOriginal: v.precioOriginal,
            precioBazar: v.precioBazar,
            descripcion: _campoProducto('inputDescripcionProducto'),
            etiquetas: v.etiquetas,
            formas: obtenerEtiquetasForma(),
            eventos: obtenerEtiquetasEvento(),
            subEtiquetas: _subEtiquetasProducto.slice(),
            alto: v.alto,
            ancho: v.ancho,
            medidasTexto: edicion.medidasTexto,
            video: v.video,
            existencia: v.existencia,
            enOferta: _toggleProductoActivo('btnEnOfertaProducto'),
            masVendido: _toggleProductoActivo('btnMasVendidoProducto'),
            imagenes: imagenes
        });

        if (resultado.ok) {
            _filasEditadas[edicion.fila] = true;
            _limpiarCacheCatalogo();
            // Mesa: mantiene el vínculo del producto y, si cambió el precio original, mueve su celda a la mesa que le toca
            var avisoMesa = '';
            try {
                if (typeof window.mesaProductoEditado === 'function') {
                    avisoMesa = await window.mesaProductoEditado({
                        nombreAntes: edicion.nombre, imagenAntes: edicion.imagenPrincipal || '',
                        nombre: resultado.nombre || v.nombre, imagenNueva: imagenes[0] || '',
                        precioAntes: edicion.precioOriginal, precioNuevo: Number(v.precioOriginal),
                        etiquetas: (v.etiquetas || []).concat(obtenerEtiquetasForma())
                    }) || '';
                }
            } catch (eMesa) { console.warn('[mesa] producto editado', eMesa); }
            mostrarToast('✅ «' + (resultado.nombre || v.nombre) + '» actualizado en la fila ' + edicion.fila + '. Recarga la página en unos segundos para ver los cambios.' + avisoMesa, 8000);
            limpiarFormularioProducto();
            _salirModoEdicion();
            cerrarSubmenuAgregarProducto();
            if (typeof cerrarModalProducto === 'function') cerrarModalProducto();
        } else {
            mostrarToast('❌ ' + (resultado.error || 'No se pudieron guardar los cambios.'), 7000);
        }
    } catch (err) {
        console.error('[editar producto polo]', err);
        mostrarToast('❌ Error al guardar: ' + (err && err.message ? err.message : 'conexión'), 6000);
    } finally {
        _guardandoProducto = false;
        if (btn) btn.textContent = _textoBtnGuardar();
        validarFormularioProducto();
    }
}

// ── Mover / intercambiar producto de fila (mismo sistema que Yesos Fer) ──
// El número "# N" de cada producto es su fila en la hoja. Para mover un producto se escribe la fila destino:
//  • si esa fila está ocupada, los dos productos se INTERCAMBIAN;
//  • si está libre, el producto se mueve ahí y su fila anterior queda vacía;
//  • si se deja vacía, pasa a la última fila disponible.
var FILA_MIN_DESTINO = 2;         // la fila 1 son los encabezados
var FILA_MAX_DESTINO = 1000;      // igual que FILA_MAX en CodePolo.gs

var _moverProducto = null;   // { fila, nombre } del producto que se está por mover
var _moviendoProducto = false;

// Devuelve un texto de error si la fila no se puede usar, o '' si está bien.
function _errorFilaDestino(n) {
    if (!isFinite(n) || Math.floor(n) !== n) return 'Escribe un número de fila entero.';
    if (n < FILA_MIN_DESTINO) return 'La fila 1 son los encabezados. Elige la fila 2 o una mayor.';
    if (n > FILA_MAX_DESTINO) return 'La fila máxima permitida es la ' + FILA_MAX_DESTINO + '.';
    return '';
}

// Producto de Polo que está ahora en la fila n de la hoja (o undefined si está libre)
function _productoEnFila(n) {
    return (typeof listaProductos !== 'undefined' ? listaProductos : []).filter(function (p) {
        return !p._origenExterno && (p.id + 1) === n;
    })[0];
}

// Botones − / + del campo de fila. Vacío = "última fila disponible".
function ajustarFilaMover(delta) {
    var el = document.getElementById('inputMoverFila');
    if (!el) return;
    var actual = parseInt(el.value, 10);
    if (isNaN(actual)) {
        if (delta > 0) el.value = String(FILA_MIN_DESTINO);
    } else {
        var nuevo = actual + delta;
        el.value = nuevo < FILA_MIN_DESTINO ? '' : String(Math.min(FILA_MAX_DESTINO, nuevo));
    }
    actualizarAvisoMover();
}

function abrirMoverProducto() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) return; // por si acaso; el servidor vuelve a verificar
    var datos = (typeof _datosProductoEliminable === 'function') ? _datosProductoEliminable() : null;
    if (!datos) { mostrarToast('Este producto no se puede mover desde aquí.'); return; }
    if (_adminBloqueado(datos.fila)) return;
    if (!CONFIG.APPS_SCRIPT_URL) { mostrarToast('Falta configurar APPS_SCRIPT_URL en config.js.'); return; }

    _moverProducto = datos;
    var info = document.getElementById('mmpProducto');
    if (info) info.textContent = '«' + datos.nombre + '» está en la fila ' + datos.fila + '.';
    var input = document.getElementById('inputMoverFila');
    if (input) input.value = '';
    actualizarAvisoMover();
    document.getElementById('modalMoverProducto').classList.add('abierto');
    if (input) setTimeout(function () { input.focus(); }, 50);
}

function cerrarMoverProducto() {
    if (_moviendoProducto) return;
    var m = document.getElementById('modalMoverProducto');
    if (m) m.classList.remove('abierto');
    _moverProducto = null;
}

// Explica en vivo qué va a pasar con la fila escrita y habilita/deshabilita "Mover"
function actualizarAvisoMover() {
    var aviso = document.getElementById('mmpAviso');
    var btn = document.getElementById('btnConfirmarMover');
    if (!aviso || !_moverProducto) return;
    var texto = _campoProducto('inputMoverFila');
    var msg = '', error = false;
    if (texto === '') {
        msg = 'Sin fila elegida: el producto pasará a la última fila disponible de la hoja.';
    } else {
        var n = Number(texto);
        var err = _errorFilaDestino(n);
        if (err) { msg = err; error = true; }
        else if (n === _moverProducto.fila) { msg = 'El producto ya está en esa fila.'; error = true; }
        else {
            var ocupante = _productoEnFila(n);
            msg = ocupante
                ? 'La fila ' + n + ' está ocupada por «' + ocupante.nombre + '»: se intercambiarán (ese producto pasará a la fila ' + _moverProducto.fila + ').'
                : 'La fila ' + n + ' está libre: el producto se moverá ahí y la fila ' + _moverProducto.fila + ' quedará vacía.';
        }
    }
    aviso.textContent = msg;
    aviso.classList.toggle('error', error);
    if (btn) btn.disabled = error || _moviendoProducto;
}

async function confirmarMoverProducto() {
    if (_moviendoProducto || !_moverProducto) return;
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) { mostrarToast('No tienes permisos de administrador.'); return; }
    if (_adminBloqueado(_moverProducto.fila)) return;

    var texto = _campoProducto('inputMoverFila');
    var cuerpo = { accion: 'mover', fila: _moverProducto.fila, nombreOriginal: _moverProducto.nombre, filaDestino: texto };
    if (texto !== '') {
        var n = Number(texto);
        var err = _errorFilaDestino(n);
        if (err) { mostrarToast(err); return; }
        if (n === _moverProducto.fila) { mostrarToast('El producto ya está en esa fila.'); return; }
        // El servidor comprueba que en el destino siga lo mismo que ve esta página ('' = esperaba que estuviera libre)
        var ocupante = _productoEnFila(n);
        cuerpo.nombreDestino = ocupante ? String(ocupante.nombre || '').trim() : '';
    }
    if (!CONFIG.APPS_SCRIPT_URL) { mostrarToast('Falta configurar APPS_SCRIPT_URL en config.js.'); return; }

    var btn = document.getElementById('btnConfirmarMover');
    _moviendoProducto = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Moviendo...'; }
    var producto = _moverProducto;
    try {
        cuerpo.idToken = await user.getIdToken(true);
        var r = await _postAppsScript(cuerpo);
        if (r.ok) {
            _catalogoMovido = true; // los números de fila de la página ya no valen hasta recargar
            _limpiarCacheCatalogo();
            _moviendoProducto = false;
            cerrarMoverProducto();
            if (typeof cerrarModalProducto === 'function') cerrarModalProducto();
            mostrarToast(r.intercambio
                ? '✅ Intercambiados: fila ' + r.filaOrigen + ' ↔ fila ' + r.filaDestino + '. Recarga la página en unos segundos.'
                : '✅ «' + (r.nombre || producto.nombre) + '» movido a la fila ' + r.filaDestino + '. Recarga la página en unos segundos.', 6000);
        } else {
            mostrarToast('❌ ' + (r.error || 'No se pudo mover el producto.'), 7000);
        }
    } catch (e) {
        console.error('[mover producto polo]', e);
        mostrarToast('❌ Error al mover: ' + (e && e.message ? e.message : 'conexión'), 6000);
    } finally {
        _moviendoProducto = false;
        if (btn) btn.textContent = 'Mover';
        actualizarAvisoMover();
    }
}


// ══════════════════════════════════════════════════════════════════════════════
// Etiquetas nuevas (principal, evento y forma)
// Debajo de cada zona hay un botón "Agregar etiqueta nueva". La etiqueta se guarda en el Apps Script
// (CodePolo.gs, acción "etiquetaAgregar") y desde entonces aparece como un botón más en su zona,
// en cualquier dispositivo. El emoji se sugiere solo según el nombre y se puede cambiar.
// ══════════════════════════════════════════════════════════════════════════════
var _TIPOS_ETIQUETA_NUEVA = {
    principal: { gridId: 'chipsEtiquetaPrincipal', alternar: alternarEtiquetaPrincipal, titulo: 'Nueva etiqueta principal', emojiBase: '🏷️', ejemplo: 'Ej. Recuerdos' },
    evento:    { gridId: 'chipsEtiquetaEvento',    alternar: alternarEtiquetaEvento,    titulo: 'Nuevo evento',             emojiBase: '🎉', ejemplo: 'Ej. Día de la secretaria' },
    forma:     { gridId: 'chipsEtiquetaForma',     alternar: alternarEtiquetaForma,     titulo: 'Nueva forma',              emojiBase: '✨', ejemplo: 'Ej. Portarretratos' }
};

// Palabras clave → emoji. Se usa el primero que coincida (por eso lo más específico va antes).
// Las palabras de 3 letras o menos deben coincidir completas; las demás coinciden si están dentro del nombre.
var _EMOJIS_POR_PALABRA = [
    // Eventos
    [['luctuoso', 'novenario', 'funeral', 'velorio', 'difunto', 'defuncion'], '🕯️'],
    [['muerto', 'catrina', 'calavera', 'ofrenda'], '💀'],
    [['condolen', 'pesame', 'duelo'], '🤍'],
    [['ano nuevo', 'fin de ano', 'nochevieja'], '🎆'],
    [['navid', 'nochebuena'], '🎄'],
    [['posada', 'farol'], '🏮'],
    [['aniversario', 'bodas de'], '💞'],
    [['despedida de soltera', 'soltera'], '🥂'],
    [['soltero'], '🍻'],
    [['boda', 'novia', 'novio', 'matrimonio'], '💍'],
    [['compromiso', 'pedida de mano'], '💑'],
    [['quince', 'xv', 'rey'], '👑'],
    [['bautizo'], '🕊️'],
    [['comunion'], '🙏'],
    [['confirmacion'], '✝️'],
    [['sacerdo', 'ordenacion', 'rosario'], '📿'],
    [['baby', 'bebe', 'nacimiento', 'recien nacido'], '🍼'],
    [['revelacion', 'genero'], '💙'],
    [['gradua', 'titulacion', 'diploma'], '🎓'],
    [['maestro', 'maestra', 'profesor', 'docente'], '📚'],
    [['estudiante', 'escuela'], '🎒'],
    [['madre', 'mama'], '🌷'],
    [['padre', 'papa'], '👔'],
    [['valentin', 'amor', 'enamorados', 'pareja'], '❤️'],
    [['nino', 'infantil', 'infancia'], '🧸'],
    [['cumple', 'pastel'], '🎂'],
    [['halloween', 'brujas', 'bruja'], '🎃'],
    [['pascua', 'semana santa'], '🐣'],
    [['independencia', 'patria', 'mexican'], '🇲🇽'],
    [['jubila', 'retiro'], '🏖️'],
    [['negocio', 'apertura', 'inaugura', 'tienda'], '🏪'],
    [['agradec', 'gracias'], '🙌'],
    [['bienvenida'], '👋'],
    [['fiesta', 'celebra', 'evento', 'festejo'], '🎉'],
    [['regalo', 'obsequio', 'recuerdo', 'detalle', 'souvenir'], '🎁'],
    // Formas y objetos
    [['unicornio'], '🦄'], [['dragon'], '🐉'], [['mariposa'], '🦋'], [['elefante'], '🐘'], [['tortuga'], '🐢'],
    [['perro', 'perrito', 'cachorro'], '🐶'], [['gato', 'gatito'], '🐱'], [['conejo'], '🐰'], [['oso', 'osito'], '🐻'],
    [['pajaro', 'ave', 'paloma', 'buho'], '🐦'], [['pez', 'pescado', 'delfin'], '🐟'], [['cerdo', 'cochinito'], '🐷'],
    [['vaca', 'toro'], '🐮'], [['leon'], '🦁'], [['caballo'], '🐴'], [['abeja'], '🐝'], [['animal', 'mascota'], '🐾'],
    [['angel', 'angelito', 'querubin'], '👼'], [['virgen', 'guadalupe', 'santo', 'santa', 'religios', 'cristo'], '⛪'],
    [['cruz'], '✝️'], [['corazon'], '❤️'], [['estrella'], '⭐'], [['luna'], '🌙'], [['sol'], '☀️'],
    [['personaje', 'caricatura', 'disney', 'muneco'], '🎭'],
    [['suculenta'], '🪴'], [['cactus'], '🌵'], [['arbol'], '🌳'], [['hoja', 'hojas'], '🍃'],
    [['maceta', 'planta', 'jardin'], '🌱'], [['rosa'], '🌹'], [['flor', 'flores', 'ramo'], '🌸'],
    [['centro de mesa'], '🌸'],
    [['tazon', 'taza', 'vaso', 'jarra'], '🥣'], [['copa'], '🍷'], [['plato', 'charola', 'bandeja'], '🍽️'],
    [['canasta', 'cesta'], '🧺'], [['caja', 'paquete', 'empaque'], '📦'],
    [['portarretrato', 'marco', 'cuadro', 'foto'], '🖼️'], [['espejo'], '🪞'], [['llavero'], '🔑'], [['iman'], '🧲'],
    [['jabon'], '🧼'], [['incienso', 'sahumerio', 'copal'], '🪔'], [['aroma', 'esencia', 'perfume', 'fragancia'], '🌺'],
    [['porta vela', 'portavela', 'vela', 'cirio'], '🕯️'],
    [['alhajero', 'alajero', 'joyero', 'anillo'], '💍'], [['collar', 'joya', 'diamante'], '💎'],
    [['lampara', 'luz', 'foco'], '💡'], [['reloj'], '⏰'], [['libro', 'biblia'], '📖'],
    [['musica', 'guitarra', 'piano'], '🎵'], [['futbol', 'balon', 'deporte'], '⚽'], [['carro', 'auto', 'coche'], '🚗'],
    [['casa', 'hogar'], '🏠'], [['cocina'], '🍳'],
    [['lazo', 'liston'], '🎀'], [['brillo', 'glitter', 'diamantina', 'aditamento'], '✨'],
    [['pintura', 'pincel', 'color', 'pintado'], '🎨'], [['figura', 'escultura', 'estatua'], '🗿'],
    [['base', 'pedestal', 'yeso', 'piedra'], '🪨'], [['etiqueta'], '🏷️'],
    [['oferta', 'promo', 'descuento', 'rebaja'], '🔥'], [['nuevo', 'novedad'], '🆕'],
    [['decora', 'adorno'], '🎀'], [['arreglo'], '🕯️']
];

function _normalizarTextoEtiqueta(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ñ/g, 'n').replace(/\s+/g, ' ').trim();
}

// Sugiere un emoji parecido a lo que dice el nombre; si no reconoce nada usa uno genérico del tipo.
function _sugerirEmojiEtiqueta(texto, tipo) {
    var n = _normalizarTextoEtiqueta(texto);
    var base = (_TIPOS_ETIQUETA_NUEVA[tipo] || _TIPOS_ETIQUETA_NUEVA.principal).emojiBase;
    if (!n) return base;
    var palabras = n.split(/[^a-z0-9]+/).filter(Boolean);
    for (var i = 0; i < _EMOJIS_POR_PALABRA.length; i++) {
        var claves = _EMOJIS_POR_PALABRA[i][0];
        for (var j = 0; j < claves.length; j++) {
            var c = _normalizarTextoEtiqueta(claves[j]);
            if (c.length <= 3 ? palabras.indexOf(c) !== -1 : n.indexOf(c) !== -1) return _EMOJIS_POR_PALABRA[i][1];
        }
    }
    return base;
}

// Mismas reglas que CodePolo.gs para convertir el nombre en el valor que se guarda en la hoja
function _valorEtiquetaNueva(tipo, texto) {
    var t = String(texto || '');
    if (tipo === 'evento') {
        return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').substring(0, 40);
    }
    return t.replace(/[|,]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().substring(0, 40);
}

function _leerCacheEtiquetasNuevas() {
    try {
        var o = JSON.parse(localStorage.getItem(_CLAVE_CACHE_ETIQUETAS) || 'null');
        if (o) _fijarEtiquetasPersonalizadas(o, false);
    } catch (e) { /* sin caché: se pedirán al servidor */ }
}

function _fijarEtiquetasPersonalizadas(o, guardarCache) {
    var limpio = { principal: [], evento: [], forma: [] };
    ['principal', 'evento', 'forma'].forEach(function (tipo) {
        (o && Array.isArray(o[tipo]) ? o[tipo] : []).forEach(function (it) {
            if (it && it.v && it.t) limpio[tipo].push({ v: String(it.v), e: String(it.e || ''), t: String(it.t) });
        });
    });
    _etiquetasPersonalizadas = limpio;
    if (guardarCache) { try { localStorage.setItem(_CLAVE_CACHE_ETIQUETAS, JSON.stringify(limpio)); } catch (e) {} }
}

function _chipDeValor(grid, valor) {
    var chips = grid.querySelectorAll('.sap-chip');
    for (var i = 0; i < chips.length; i++) if (chips[i].getAttribute('data-valor') === valor) return chips[i];
    return null;
}

// Agrega al final de cada zona los botones de las etiquetas nuevas que todavía no estén dibujados
function _dibujarEtiquetasPersonalizadas() {
    Object.keys(_TIPOS_ETIQUETA_NUEVA).forEach(function (tipo) {
        var cfg = _TIPOS_ETIQUETA_NUEVA[tipo];
        var grid = document.getElementById(cfg.gridId);
        if (!grid) return;
        (_etiquetasPersonalizadas[tipo] || []).forEach(function (it) {
            if (_chipDeValor(grid, it.v)) return;
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'sap-chip';
            b.setAttribute('data-valor', it.v);
            b.setAttribute('data-nueva', '1');
            b.setAttribute('aria-pressed', 'false');
            b.textContent = (it.e ? it.e + ' ' : '') + it.t;
            b.addEventListener('click', function () { cfg.alternar(b); });
            grid.appendChild(b);
        });
    });
    if (typeof _aplicarAjustesEtiquetas === 'function') _aplicarAjustesEtiquetas();
}

// Pide al servidor la lista completa (solo administradores) y la dibuja
async function _cargarEtiquetasPersonalizadas() {
    if (_etiquetasNuevasCargadas || _cargandoEtiquetasNuevas) return;
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user) || !CONFIG.APPS_SCRIPT_URL) return;
    _cargandoEtiquetasNuevas = true;
    try {
        var idToken = await user.getIdToken();
        var r = await _postAppsScript({ idToken: idToken, accion: 'etiquetasLeer' });
        if (r && r.ok && r.etiquetas) {
            _fijarEtiquetasPersonalizadas(r.etiquetas, true);
            _dibujarEtiquetasPersonalizadas();
            _etiquetasNuevasCargadas = true;
        } else {
            console.warn('[etiquetas nuevas polo]', r && r.error);
        }
    } catch (e) {
        console.warn('[etiquetas nuevas polo] no se pudieron cargar:', e);
    } finally {
        _cargandoEtiquetasNuevas = false;
    }
}

function _estadoEtiquetaNueva(txt, error) {
    var e = document.getElementById('sapEtiquetaNuevaEstado');
    if (!e) return;
    e.textContent = txt || '';
    e.classList.toggle('error', !!error);
}

function abrirEtiquetaNueva(tipo) {
    var cfg = _TIPOS_ETIQUETA_NUEVA[tipo];
    var modal = document.getElementById('sapModalEtiquetaNueva');
    if (!cfg || !modal) return;
    _tipoEtiquetaNueva = tipo;
    _emojiEtiquetaEditadoAMano = false;
    document.getElementById('sapEtiquetaNuevaTitulo').textContent = cfg.titulo;
    var nombre = document.getElementById('inputEtiquetaNuevaNombre');
    var emoji = document.getElementById('inputEtiquetaNuevaEmoji');
    nombre.value = '';
    nombre.placeholder = cfg.ejemplo;
    emoji.value = cfg.emojiBase;
    _estadoEtiquetaNueva('');
    var g = document.getElementById('btnGuardarEtiquetaNueva');
    if (g) { g.disabled = true; g.textContent = 'Agregar'; }
    modal.classList.add('abierto');
    setTimeout(function () { nombre.focus(); }, 50);
}

function cerrarEtiquetaNueva() {
    if (_guardandoEtiquetaNueva) return;
    var modal = document.getElementById('sapModalEtiquetaNueva');
    if (modal) modal.classList.remove('abierto');
    _tipoEtiquetaNueva = null;
}

function _alEscribirEtiquetaNueva() {
    var nombre = document.getElementById('inputEtiquetaNuevaNombre');
    var emoji = document.getElementById('inputEtiquetaNuevaEmoji');
    if (!_emojiEtiquetaEditadoAMano) emoji.value = _sugerirEmojiEtiqueta(nombre.value, _tipoEtiquetaNueva);
    var g = document.getElementById('btnGuardarEtiquetaNueva');
    if (g && !_guardandoEtiquetaNueva) g.disabled = _valorEtiquetaNueva(_tipoEtiquetaNueva, nombre.value) === '';
    _estadoEtiquetaNueva('');
}

async function guardarEtiquetaNueva() {
    if (_guardandoEtiquetaNueva || !_tipoEtiquetaNueva) return;
    var tipo = _tipoEtiquetaNueva;
    var cfg = _TIPOS_ETIQUETA_NUEVA[tipo];
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) { _estadoEtiquetaNueva('No tienes permisos de administrador.', true); return; }
    if (!CONFIG.APPS_SCRIPT_URL) { _estadoEtiquetaNueva('Falta configurar APPS_SCRIPT_URL en config.js.', true); return; }

    var texto = document.getElementById('inputEtiquetaNuevaNombre').value.replace(/\s+/g, ' ').trim().substring(0, 28);
    var valor = _valorEtiquetaNueva(tipo, texto);
    if (!texto || !valor) { _estadoEtiquetaNueva('Escribe un nombre con letras o números.', true); return; }
    var grid = document.getElementById(cfg.gridId);
    if (grid && _chipDeValor(grid, valor)) { _estadoEtiquetaNueva('Ya existe una etiqueta con ese nombre en esta zona.', true); return; }
    var emoji = document.getElementById('inputEtiquetaNuevaEmoji').value.trim() || _sugerirEmojiEtiqueta(texto, tipo);

    var btn = document.getElementById('btnGuardarEtiquetaNueva');
    _guardandoEtiquetaNueva = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
    _estadoEtiquetaNueva('');
    try {
        var idToken = await user.getIdToken(true);
        var r = await _postAppsScript({ idToken: idToken, accion: 'etiquetaAgregar', tipo: tipo, texto: texto, emoji: emoji });
        if (r && r.ok && r.etiquetas) {
            _fijarEtiquetasPersonalizadas(r.etiquetas, true);
            _etiquetasNuevasCargadas = true;
            _dibujarEtiquetasPersonalizadas();
            // La etiqueta recién creada queda seleccionada para el producto que se está llenando
            var chip = grid ? _chipDeValor(grid, r.valor || valor) : null;
            if (chip && !chip.classList.contains('activo')) cfg.alternar(chip);
            _guardandoEtiquetaNueva = false;
            cerrarEtiquetaNueva();
            mostrarToast(r.existente ? 'Esa etiqueta ya existía.' : '✅ Etiqueta «' + texto + '» agregada.');
        } else {
            var err = (r && r.error) || 'No se pudo guardar la etiqueta.';
            if (/no reconocida/i.test(err)) err += ' Implementa la última versión de CodePolo.gs.';
            _estadoEtiquetaNueva(err, true);
        }
    } catch (e) {
        console.error('[etiqueta nueva polo]', e);
        _estadoEtiquetaNueva('Error al guardar: ' + (e && e.message ? e.message : 'conexión'), true);
    } finally {
        _guardandoEtiquetaNueva = false;
        if (btn) { btn.textContent = 'Agregar'; btn.disabled = _valorEtiquetaNueva(_tipoEtiquetaNueva, document.getElementById('inputEtiquetaNuevaNombre').value) === ''; }
    }
}

// Crea los botones "Agregar etiqueta nueva" y el diálogo (no hace falta tocar index.html)
function _prepararEtiquetasNuevas() {
    var sub = document.getElementById('submenuAgregarProducto');
    if (!sub) { setTimeout(_prepararEtiquetasNuevas, 300); return; }
    if (document.getElementById('sapModalEtiquetaNueva')) return;

    Object.keys(_TIPOS_ETIQUETA_NUEVA).forEach(function (tipo) {
        var grid = document.getElementById(_TIPOS_ETIQUETA_NUEVA[tipo].gridId);
        if (!grid) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sap-btn-etiqueta-nueva';
        b.textContent = '➕ Agregar etiqueta nueva';
        b.addEventListener('click', function () { abrirEtiquetaNueva(tipo); });
        grid.insertAdjacentElement('afterend', b);
    });

    var modal = document.createElement('div');
    modal.id = 'sapModalEtiquetaNueva';
    modal.className = 'sap-modal-etiqueta';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML =
        '<div class="sap-modal-etiqueta-caja">' +
            '<h4 id="sapEtiquetaNuevaTitulo">Nueva etiqueta</h4>' +
            '<label class="panel-nombre-label" for="inputEtiquetaNuevaNombre">Nombre</label>' +
            '<div class="sap-fila-titulo">' +
                '<input id="inputEtiquetaNuevaEmoji" class="panel-nombre-input sap-emoji-input" type="text" maxlength="8" autocomplete="off" aria-label="Emoji">' +
                '<input id="inputEtiquetaNuevaNombre" class="panel-nombre-input" type="text" maxlength="28" autocomplete="off" enterkeyhint="done">' +
            '</div>' +
            '<p class="sap-nota">El emoji se elige solo según el nombre; si quieres otro, escríbelo en el cuadro de la izquierda. La etiqueta queda guardada para usarla siempre.</p>' +
            '<p class="sap-estado" id="sapEtiquetaNuevaEstado"></p>' +
            '<div class="panel-nombre-acciones">' +
                '<button type="button" class="panel-nombre-btn cancelar" id="btnCancelarEtiquetaNueva">Cancelar</button>' +
                '<button type="button" class="panel-nombre-btn guardar" id="btnGuardarEtiquetaNueva" disabled>Agregar</button>' +
            '</div>' +
        '</div>';
    sub.appendChild(modal);

    document.getElementById('btnCancelarEtiquetaNueva').addEventListener('click', cerrarEtiquetaNueva);
    document.getElementById('btnGuardarEtiquetaNueva').addEventListener('click', guardarEtiquetaNueva);
    modal.addEventListener('click', function (ev) { if (ev.target === modal) cerrarEtiquetaNueva(); });
    document.getElementById('inputEtiquetaNuevaNombre').addEventListener('input', _alEscribirEtiquetaNueva);
    document.getElementById('inputEtiquetaNuevaNombre').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); var g = document.getElementById('btnGuardarEtiquetaNueva'); if (g && !g.disabled) guardarEtiquetaNueva(); }
    });
    document.getElementById('inputEtiquetaNuevaEmoji').addEventListener('input', function () { _emojiEtiquetaEditadoAMano = true; });

    _leerCacheEtiquetasNuevas();
    _dibujarEtiquetasPersonalizadas();
    _cargarEtiquetasPersonalizadas();
}
_prepararEtiquetasNuevas();

// El editor de imagen terminó de (re)dibujar o se reinició: se actualiza el botón de imagen y "Guardar"
document.addEventListener('editorImagenCambio', function () {
    _renderExtrasProducto();
    validarFormularioProducto();
});


// ══════════════════════════════════════════════════════════════
// ⚙️ Editar desde la lista de productos (solo administradores)
// Pone un botón ⚙️ en la esquina superior derecha de cada tarjeta del catálogo de Polo (#gridProductos),
// para abrir "Configurar producto" sin entrar al producto. Los botones se agregan solo cuando hay un
// administrador con sesión iniciada y se quitan si cierra sesión; no existen para los demás usuarios.
// Las tarjetas se vuelven a dibujar cuando cambian los filtros, así que se vigila el grid.
// ══════════════════════════════════════════════════════════════
function editarProductoDesdeTarjeta(card) {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user)) return; // por si acaso; el servidor vuelve a verificar
    window._cardModalActual = card;   // abrirSubmenuEditarProducto lee de aquí la tarjeta (igual que cuando se abre desde el modal)
    abrirSubmenuEditarProducto();
}

function actualizarBotonesEditarTarjetas() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    var admin = (typeof esCorreoAdmin === 'function') && esCorreoAdmin(user);
    document.querySelectorAll('#gridProductos .card-dinamica').forEach(function (card) {
        var actual = card.querySelector('.btn-editar-card-admin');
        // Solo los productos de la hoja de Polo se pueden editar (mismo criterio que el botón del modal)
        var editable = admin && !card.getAttribute('data-origen-externo') && !!card.getAttribute('data-sheet-row');
        if (!editable) { if (actual) actual.remove(); return; }
        if (actual) return;
        var cont = card.querySelector('.img-contenedor-dinamico');
        if (!cont) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-editar-card-admin';
        b.setAttribute('aria-label', 'Editar producto');
        b.title = 'Configurar producto';
        b.textContent = '⚙️';
        b.style.cssText = 'position:absolute; top:6px; right:6px; z-index:10; width:38px; height:38px; padding:0; border:none; border-radius:50%; ' +
            'background:rgba(255,255,255,0.92); box-shadow:0 2px 8px rgba(0,0,0,0.18); cursor:pointer; font-size:18px; line-height:1; ' +
            'display:flex; align-items:center; justify-content:center;';
        b.addEventListener('click', function (e) {
            e.stopPropagation(); // que no se abra el modal del producto
            editarProductoDesdeTarjeta(card);
        });
        cont.appendChild(b);
    });
}

(function engancharBotonesEditarTarjetas() {
    if (typeof auth === 'undefined' || !auth.onAuthStateChanged || typeof esCorreoAdmin !== 'function') {
        setTimeout(engancharBotonesEditarTarjetas, 300);
        return;
    }
    var pendiente = 0;
    function programar() {
        if (pendiente) return;
        pendiente = requestAnimationFrame(function () { pendiente = 0; actualizarBotonesEditarTarjetas(); });
    }
    function vigilarGrid() {
        var grid = document.getElementById('gridProductos');
        if (!grid) { setTimeout(vigilarGrid, 300); return; }
        new MutationObserver(programar).observe(grid, { childList: true });
        programar();
    }
    auth.onAuthStateChanged(programar);
    vigilarGrid();
})();

// ── Arrastrar imágenes desde «Mis archivos» (en vez de presionar el botón) ──
// Con el formulario abierto, soltar una o varias imágenes EN CUALQUIER PARTE del formulario las agrega:
//  · sobre el botón «Agregar imagen» = imagen principal (si ya había una, la reemplaza; se toma solo una foto).
//  · en cualquier otro lugar: sin imagen principal → la 1ª foto es la principal y las demás quedan como adicionales;
//    con imagen principal → se agregan como fotos adicionales.
// Los avisos (eventos) se escuchan en todo el documento, así que no dependen de que un elemento concreto siga siendo el mismo.
(function engancharArrastrarImagenes() {
    if (window.__poloArrastrarImagenes) return;
    window.__poloArrastrarImagenes = true;

    function _sub() { return document.getElementById('submenuAgregarProducto'); }
    function _formularioAbierto() { var s = _sub(); return !!s && s.classList.contains('abierto'); }
    function _elemento(e) { var t = e.target; return t && t.nodeType === 1 ? t : (t && t.parentElement) || null; }
    function _dentroDelFormulario(e) {
        var s = _sub(), t = _elemento(e);
        if (!s || !t || !s.contains(t)) return false;
        return !(t.closest && t.closest('.sap-modal-etiqueta.abierto, .panel-nombre-modal'));   // con un cuadro abierto encima no se suelta nada
    }
    function _hayArchivos(e) {
        var t = e.dataTransfer && e.dataTransfer.types;
        return !!t && Array.prototype.indexOf.call(t, 'Files') !== -1;
    }
    function _archivosSoltados(dt) {
        var lista = Array.prototype.slice.call((dt && dt.files) || []);
        if (!lista.length && dt && dt.items) {
            Array.prototype.forEach.call(dt.items, function (it) {
                if (it.kind === 'file') { var f = it.getAsFile(); if (f) lista.push(f); }
            });
        }
        return lista;
    }
    function _soloImagenes(lista) {
        // Algunos archivos (webp, avif, jfif, heic…) llegan sin tipo desde la carpeta: también se reconocen por su extensión
        return lista.filter(function (f) {
            return /^image\//.test(f.type) || (!f.type && /\.(jpe?g|jfif|png|webp|gif|avif|bmp|heic|heif)$/i.test(f.name || ''));
        });
    }

    var _tMarca = null;
    function _marcar(on) {
        var z = document.querySelector('#submenuAgregarProducto .sap-bloque-imagenes');
        if (z) z.classList.toggle('sap-arrastrando', on);
    }

    function _alArrastrar(e) {
        if (!_formularioAbierto() || !_hayArchivos(e)) return;
        if (!_dentroDelFormulario(e)) return;
        e.preventDefault();
        try { e.dataTransfer.dropEffect = 'copy'; } catch (x) {}
        _marcar(true);
        clearTimeout(_tMarca);
        _tMarca = setTimeout(function () { _marcar(false); }, 160);   // se apaga solo cuando el archivo sale del formulario
    }
    document.addEventListener('dragenter', _alArrastrar, true);
    document.addEventListener('dragover', _alArrastrar, true);

    document.addEventListener('drop', async function (e) {
        if (!_formularioAbierto() || !_hayArchivos(e)) return;
        // Soltar un archivo fuera de los lugares válidos no debe abrirlo en la pestaña (se perdería el formulario)
        e.preventDefault();
        if (!_dentroDelFormulario(e)) return;
        e.stopPropagation();
        clearTimeout(_tMarca); _marcar(false);
        try {
            var todos = _archivosSoltados(e.dataTransfer);
            var archivos = _soloImagenes(todos);
            console.log('[polo] soltaste', todos.length, 'archivo(s);', archivos.length, 'imagen(es):', todos.map(function (f) { return f.name + ' (' + (f.type || 'sin tipo') + ')'; }));
            if (!archivos.length) { mostrarToast(todos.length ? 'Esos archivos no son imágenes. Suelta JPG, PNG, WEBP…' : 'El navegador no recibió ningún archivo. Intenta arrastrarlo de nuevo o usa el botón.'); return; }
            if (_procesandoFotosProducto) { mostrarToast('Espera a que termine de preparar las fotos.'); return; }

            var t = _elemento(e);
            var sobreBoton = !!(t && t.closest && t.closest('.sap-agregar-imagen'));
            var hayPrincipal = _hayImagenPrincipal();

            // Los archivos se pasan directo a las funciones del formulario (sin meterlos en el <input type=file>)
            if (sobreBoton || !hayPrincipal) {
                var lista = hayPrincipal ? archivos.slice(0, 1) : archivos;   // reemplazar la principal = una sola foto
                if (hayPrincipal && archivos.length > 1) mostrarToast('Se tomó solo la primera como imagen principal.');
                await previsualizarImagenProducto({ target: { files: lista, value: '' } });
            } else {
                await agregarImagenesExtraProducto({ target: { files: archivos, value: '' } });
            }
        } catch (err) {
            console.error('[polo] error al soltar imágenes:', err);
            mostrarToast('❌ No se pudo agregar la imagen: ' + ((err && err.message) || err));
        }
    }, true);
    console.log('[polo] arrastrar imágenes al formulario: listo');
})();


// ══════════════════════════════════════════════════════════════════════════════
// Emojis editables y orden libre de las etiquetas (solo administradores)
// · "✏️ Editar emojis" (arriba de cada zona): al activarlo, tocar una etiqueta abre un cuadro para cambiarle el emoji.
// · Mantener presionada una etiqueta (≈0.4 s) y arrastrarla la mueve; al soltarla queda ahí para siempre.
// Todo se guarda en el celular/PC al instante y se sincroniza con el Apps Script (CodePolo.gs, acciones
// "etiquetasAjustesLeer" / "etiquetasAjustesGuardar") para verse igual en todos los dispositivos.
// ══════════════════════════════════════════════════════════════════════════════
var _CLAVE_AJUSTES_ETIQUETAS = 'polo_ajustes_etiquetas_v1';
var _GRIDS_ETIQUETAS = ['chipsEtiquetaPrincipal', 'chipsEtiquetaForma', 'chipsTemaPrincipal', 'chipsTemaForma', 'chipsEtiquetaEvento'];
var _ajustesEtiquetas = { emojis: {}, orden: {} };   // emojis: { "gridId|valor": "🌿" }  ·  orden: { gridId: [valores en orden] }
var _ajustesEtiquetasCargados = false, _cargandoAjustesEtiquetas = false;
var _guardadoAjustesTimer = null, _avisoAjustesLocalMostrado = false;
var _arrastreEtiqueta = null;       // estado mientras se arrastra una etiqueta
var _ultimoArrastreEtiqueta = 0;    // para ignorar el "clic" que el navegador dispara al soltar
var _chipEmojiEditando = null;

var _RE_EMOJI_INICIAL = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\p{Emoji_Modifier}|\p{Extended_Pictographic}|\p{Regional_Indicator})*\s*/u;

// Paleta de emojis pensada para yesos, velas, arreglos y ocasiones (se muestra al editar)
var _PALETA_EMOJIS_ETIQUETA = [
    '🗿','🪨','🏺','🪴','🌱','🌿','🍃','🌸','🌺','🌷','🌹','🌻','🌵','🌳','🕯️','🪔','🔥','💎','💍','📿',
    '⛪','✝️','🙏','👼','🕊️','🕍','🐶','🐱','🐰','🐻','🐘','🦋','🐝','🦄','🐉','🐢','🐾','🎭','🧸','👑',
    '🎀','🎁','🎉','🎂','🎄','🏮','🎃','💀','🎓','📚','🍼','💞','❤️','🤍','💙','⭐','🌙','☀️','✨','🌈',
    '🥣','🍷','🥂','🍽️','🧺','📦','🖼️','🪞','🔑','🧲','🧼','💡','⏰','📖','🎵','⚽','🚗','🏠','🍳','🎨'
];

function _textoChipSinEmoji(chip) {
    var t = chip.getAttribute('data-etq-texto');
    if (t === null) {
        t = (chip.textContent || '').replace(_RE_EMOJI_INICIAL, '').trim();
        chip.setAttribute('data-etq-texto', t);
        var m = (chip.textContent || '').match(_RE_EMOJI_INICIAL);
        chip.setAttribute('data-etq-emoji-original', m ? m[0].trim() : '');
    }
    return t;
}

function _emojiActualChip(chip) {
    _textoChipSinEmoji(chip);
    var m = (chip.textContent || '').match(_RE_EMOJI_INICIAL);
    return m ? m[0].trim() : '';
}

function _ponerEmojiChip(chip, emoji) {
    var t = _textoChipSinEmoji(chip);
    chip.textContent = (emoji ? emoji + ' ' : '') + t;
}

// Se queda con el primer emoji de lo escrito (o '' si no hay ninguno válido)
function _limpiarEmojiEscrito(txt) {
    var s = String(txt == null ? '' : txt).trim();
    if (!s || /[A-Za-z0-9<>&"'\\]/.test(s.replace(/\u200D|\uFE0F/g, ''))) {
        // permite que peguen "🌿 texto": se toma solo el primer emoji
        var m = s.match(_RE_EMOJI_INICIAL);
        return m ? m[0].trim() : '';
    }
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        var it = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)[Symbol.iterator]().next();
        return it && it.value ? it.value.segment : '';
    }
    return Array.from(s).slice(0, 4).join('');
}

// Varias sugerencias según las palabras del nombre (la 1ª es la que se usa al crear la etiqueta)
function _sugerenciasEmojiEtiqueta(texto) {
    var n = _normalizarTextoEtiqueta(texto), res = [];
    if (!n) return res;
    var palabras = n.split(/[^a-z0-9]+/).filter(Boolean);
    for (var i = 0; i < _EMOJIS_POR_PALABRA.length && res.length < 8; i++) {
        var claves = _EMOJIS_POR_PALABRA[i][0];
        for (var j = 0; j < claves.length; j++) {
            var c = _normalizarTextoEtiqueta(claves[j]);
            if (c.length <= 3 ? palabras.indexOf(c) !== -1 : n.indexOf(c) !== -1) {
                if (res.indexOf(_EMOJIS_POR_PALABRA[i][1]) === -1) res.push(_EMOJIS_POR_PALABRA[i][1]);
                break;
            }
        }
    }
    return res;
}

// ── Guardado (local al instante + servidor) ──
function _leerAjustesLocales() {
    try {
        var o = JSON.parse(localStorage.getItem(_CLAVE_AJUSTES_ETIQUETAS) || 'null');
        if (o) _fijarAjustesEtiquetas(o, false);
    } catch (e) { /* sin caché */ }
}

function _fijarAjustesEtiquetas(o, guardarCache) {
    var limpio = { emojis: {}, orden: {} };
    if (o && o.emojis && typeof o.emojis === 'object') {
        Object.keys(o.emojis).forEach(function (k) {
            var e = _limpiarEmojiEscrito(o.emojis[k]);
            if (e && k.indexOf('|') > 0) limpio.emojis[k] = e;
        });
    }
    if (o && o.orden && typeof o.orden === 'object') {
        _GRIDS_ETIQUETAS.forEach(function (g) {
            if (Array.isArray(o.orden[g])) limpio.orden[g] = o.orden[g].map(String).slice(0, 200);
        });
    }
    _ajustesEtiquetas = limpio;
    if (guardarCache) { try { localStorage.setItem(_CLAVE_AJUSTES_ETIQUETAS, JSON.stringify(limpio)); } catch (e) {} }
}

function _guardarAjustesEtiquetas() {
    try { localStorage.setItem(_CLAVE_AJUSTES_ETIQUETAS, JSON.stringify(_ajustesEtiquetas)); } catch (e) {}
    clearTimeout(_guardadoAjustesTimer);
    _guardadoAjustesTimer = setTimeout(_subirAjustesEtiquetas, 700);
}

async function _subirAjustesEtiquetas() {
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user) || !CONFIG.APPS_SCRIPT_URL) return;
    try {
        var idToken = await user.getIdToken();
        var r = await _postAppsScript({ idToken: idToken, accion: 'etiquetasAjustesGuardar', ajustes: _ajustesEtiquetas });
        if (!(r && r.ok)) throw new Error((r && r.error) || 'sin respuesta');
    } catch (e) {
        console.warn('[ajustes etiquetas polo] solo quedaron en este dispositivo:', e);
        if (!_avisoAjustesLocalMostrado) {
            _avisoAjustesLocalMostrado = true;
            if (typeof mostrarToast === 'function') mostrarToast('⚠️ Se guardó en este dispositivo, pero no en el servidor. Implementa la última versión de CodePolo.gs para verlo igual en todos tus dispositivos.');
        }
    }
}

async function _cargarAjustesEtiquetas() {
    if (_ajustesEtiquetasCargados || _cargandoAjustesEtiquetas) return;
    var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
    if (!esCorreoAdmin(user) || !CONFIG.APPS_SCRIPT_URL) return;
    _cargandoAjustesEtiquetas = true;
    try {
        var idToken = await user.getIdToken();
        var r = await _postAppsScript({ idToken: idToken, accion: 'etiquetasAjustesLeer' });
        if (r && r.ok) {
            if (r.ajustes) { _fijarAjustesEtiquetas(r.ajustes, true); _aplicarAjustesEtiquetas(); }
            else if (Object.keys(_ajustesEtiquetas.emojis).length || Object.keys(_ajustesEtiquetas.orden).length) _subirAjustesEtiquetas(); // el servidor aún no tiene nada: se sube lo local
            _ajustesEtiquetasCargados = true;
        }
    } catch (e) {
        console.warn('[ajustes etiquetas polo] no se pudieron cargar:', e);
    } finally {
        _cargandoAjustesEtiquetas = false;
    }
}

// Pone los emojis elegidos y el orden guardado en los botones que ya existen
function _aplicarAjustesEtiquetas() {
    // Si se llama antes de que el archivo termine de cargar (las variables de abajo aún no existen), no se hace nada:
    // lanzar un error aquí detenía todo el script y dejaba sin registrar el arrastre de imágenes.
    if (_arrastreEtiqueta || !_GRIDS_ETIQUETAS || !_ajustesEtiquetas) return;
    _GRIDS_ETIQUETAS.forEach(function (gid) {
        var grid = document.getElementById(gid);
        if (!grid) return;
        var chips = Array.prototype.slice.call(grid.querySelectorAll('.sap-chip'));
        chips.forEach(function (chip) {
            var e = _ajustesEtiquetas.emojis[gid + '|' + chip.getAttribute('data-valor')];
            if (e && _emojiActualChip(chip) !== e) _ponerEmojiChip(chip, e);
            if (/[\u{1F537}\u{1F536}\u{1F539}\u{1F538}\u2666\u25C6\u25C7]/u.test(_emojiActualChip(chip))) chip.setAttribute('data-rombo', '1'); else chip.removeAttribute('data-rombo');
        });
        var orden = _ajustesEtiquetas.orden[gid];
        if (orden && orden.length) {
            var usados = {};
            orden.forEach(function (v) {
                var c = _chipDeValor(grid, v);
                if (c && !usados[v]) { usados[v] = 1; grid.appendChild(c); }
            });
            chips.forEach(function (c) { if (!usados[c.getAttribute('data-valor')]) grid.appendChild(c); });   // las nuevas, al final
        }
    });
}

// ── Cuadro para cambiar el emoji ──
function _abrirEmojiEtiqueta(chip, gid) {
    var modal = document.getElementById('sapModalEmojiEtiqueta');
    if (!modal) return;
    _chipEmojiEditando = { chip: chip, gid: gid };
    var texto = _textoChipSinEmoji(chip);
    document.getElementById('sapEmojiEtiquetaTitulo').textContent = 'Emoji de «' + texto + '»';
    var input = document.getElementById('inputEmojiEtiqueta');
    input.value = _emojiActualChip(chip);
    var sug = _sugerenciasEmojiEtiqueta(texto);
    var cont = document.getElementById('sapEmojiEtiquetaOpciones');
    cont.innerHTML = '';
    function agregar(e, claseExtra) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'sap-emoji-opcion' + (claseExtra ? ' ' + claseExtra : ''); b.textContent = e;
        b.setAttribute('aria-label', 'Usar ' + e);
        b.addEventListener('click', function () {
            input.value = e;
            cont.querySelectorAll('.sap-emoji-opcion.elegido').forEach(function (x) { x.classList.remove('elegido'); });
            b.classList.add('elegido');
        });
        cont.appendChild(b);
    }
    var visto = {};
    sug.forEach(function (e) { visto[e] = 1; agregar(e, 'sugerido'); });
    _PALETA_EMOJIS_ETIQUETA.forEach(function (e) { if (!visto[e]) agregar(e); });
    document.getElementById('sapEmojiEtiquetaSugNota').style.display = sug.length ? '' : 'none';
    modal.classList.add('abierto');
}

function _cerrarEmojiEtiqueta() {
    var modal = document.getElementById('sapModalEmojiEtiqueta');
    if (modal) modal.classList.remove('abierto');
    _chipEmojiEditando = null;
}

function _guardarEmojiEtiqueta(restaurar) {
    if (!_chipEmojiEditando) return;
    var chip = _chipEmojiEditando.chip, gid = _chipEmojiEditando.gid;
    var clave = gid + '|' + chip.getAttribute('data-valor');
    if (restaurar) {
        delete _ajustesEtiquetas.emojis[clave];
        var orig = chip.getAttribute('data-etq-emoji-original');
        _ponerEmojiChip(chip, orig);
    } else {
        var e = _limpiarEmojiEscrito(document.getElementById('inputEmojiEtiqueta').value);
        if (!e) { if (typeof mostrarToast === 'function') mostrarToast('Escribe o elige un emoji.'); return; }
        _ajustesEtiquetas.emojis[clave] = e;
        _ponerEmojiChip(chip, e);
    }
    _guardarAjustesEtiquetas();
    _cerrarEmojiEtiqueta();
}

// ── Arrastrar con presión larga ──
function _contenedorScrollDe(el) {
    for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        var oy = getComputedStyle(p).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    }
    return null;
}

function _iniciarArrastreEtiqueta() {
    var a = _arrastreEtiqueta;
    if (!a || a.activo) return;
    a.activo = true;
    var r = a.chip.getBoundingClientRect();
    a.offX = a.x - r.left; a.offY = a.y - r.top;
    var clon = a.chip.cloneNode(true);
    clon.removeAttribute('onclick'); clon.removeAttribute('data-valor');
    clon.className = 'sap-chip sap-chip-flotante' + (a.chip.classList.contains('activo') ? ' activo' : '');
    clon.style.width = r.width + 'px'; clon.style.height = r.height + 'px';
    document.body.appendChild(clon);
    a.clon = clon;
    a.chip.classList.add('sap-chip-hueco');
    a.grid.classList.add('sap-arrastrando');
    a.scroller = _contenedorScrollDe(a.grid);
    _moverClonEtiqueta();
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) {} }
    (function bucle() {
        if (!_arrastreEtiqueta || !_arrastreEtiqueta.activo) return;
        var arr = _arrastreEtiqueta, lim = arr.scroller ? arr.scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
        var d = 0;
        if (arr.y < lim.top + 56) d = -12; else if (arr.y > lim.bottom - 56) d = 12;
        if (d) { if (arr.scroller) arr.scroller.scrollTop += d; else window.scrollBy(0, d); _reubicarChipArrastrado(); }
        arr.raf = requestAnimationFrame(bucle);
    })();
}

function _moverClonEtiqueta() {
    var a = _arrastreEtiqueta;
    if (!a || !a.clon) return;
    a.clon.style.left = (a.x - a.offX) + 'px';
    a.clon.style.top = (a.y - a.offY) + 'px';
}

function _reubicarChipArrastrado() {
    var a = _arrastreEtiqueta;
    if (!a || !a.activo) return;
    var el = document.elementFromPoint(a.x, a.y);
    var objetivo = el && el.closest ? el.closest('.sap-chip') : null;
    if (!objetivo || objetivo === a.chip || objetivo.parentNode !== a.grid) return;
    var hijos = Array.prototype.slice.call(a.grid.children);
    if (hijos.indexOf(objetivo) < hijos.indexOf(a.chip)) a.grid.insertBefore(a.chip, objetivo);
    else a.grid.insertBefore(a.chip, objetivo.nextSibling);
}

function _terminarArrastreEtiqueta(cancelado) {
    var a = _arrastreEtiqueta;
    if (!a) return;
    clearTimeout(a.timer);
    cancelAnimationFrame(a.raf);
    document.removeEventListener('pointermove', _alMoverArrastreEtiqueta, true);
    document.removeEventListener('pointerup', _alSoltarArrastreEtiqueta, true);
    document.removeEventListener('pointercancel', _alCancelarArrastreEtiqueta, true);
    _arrastreEtiqueta = null;
    if (!a.activo) return;
    _ultimoArrastreEtiqueta = Date.now();
    if (a.clon && a.clon.parentNode) a.clon.parentNode.removeChild(a.clon);
    a.chip.classList.remove('sap-chip-hueco');
    a.grid.classList.remove('sap-arrastrando');
    if (cancelado) {
        // vuelve a su sitio anterior
        var ref = a.ordenInicial.indexOf(a.chip) + 1 < a.ordenInicial.length ? a.ordenInicial[a.ordenInicial.indexOf(a.chip) + 1] : null;
        a.grid.insertBefore(a.chip, ref);
        return;
    }
    var nuevo = Array.prototype.map.call(a.grid.querySelectorAll('.sap-chip'), function (c) { return c.getAttribute('data-valor'); });
    var viejo = a.ordenInicial.map(function (c) { return c.getAttribute('data-valor'); });
    if (nuevo.join('\u0001') !== viejo.join('\u0001')) {
        _ajustesEtiquetas.orden[a.grid.id] = nuevo;
        _guardarAjustesEtiquetas();
    }
}

function _alMoverArrastreEtiqueta(ev) {
    var a = _arrastreEtiqueta;
    if (!a || ev.pointerId !== a.id) return;
    a.x = ev.clientX; a.y = ev.clientY;
    if (!a.activo) {
        // si el dedo se mueve antes de tiempo era un desplazamiento normal, no un arrastre
        if (Math.abs(a.x - a.x0) > 9 || Math.abs(a.y - a.y0) > 9) _terminarArrastreEtiqueta(true);
        return;
    }
    ev.preventDefault();
    _moverClonEtiqueta();
    _reubicarChipArrastrado();
}
function _alSoltarArrastreEtiqueta(ev) { if (_arrastreEtiqueta && ev.pointerId === _arrastreEtiqueta.id) _terminarArrastreEtiqueta(false); }
function _alCancelarArrastreEtiqueta(ev) { if (_arrastreEtiqueta && ev.pointerId === _arrastreEtiqueta.id) _terminarArrastreEtiqueta(true); }

function _alPresionarEtiqueta(ev) {
    if (_arrastreEtiqueta || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    var chip = ev.target.closest ? ev.target.closest('.sap-chip') : null;
    var grid = ev.currentTarget;
    if (!chip || chip.parentNode !== grid) return;
    var esTactil = ev.pointerType !== 'mouse';
    _arrastreEtiqueta = {
        id: ev.pointerId, chip: chip, grid: grid, activo: false, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY,
        ordenInicial: Array.prototype.slice.call(grid.querySelectorAll('.sap-chip')),
        timer: setTimeout(_iniciarArrastreEtiqueta, esTactil ? 420 : 320)
    };
    document.addEventListener('pointermove', _alMoverArrastreEtiqueta, true);
    document.addEventListener('pointerup', _alSoltarArrastreEtiqueta, true);
    document.addEventListener('pointercancel', _alCancelarArrastreEtiqueta, true);
}

// Cada zona: arrastre + clic (en modo editar emojis el clic abre el cuadro; justo tras arrastrar no hace nada)
function _prepararZonaEtiquetas(grid) {
    if (grid.getAttribute('data-orden-listo')) return;
    grid.setAttribute('data-orden-listo', '1');
    grid.addEventListener('pointerdown', _alPresionarEtiqueta);
    grid.addEventListener('contextmenu', function (ev) { if (ev.target.closest && ev.target.closest('.sap-chip')) ev.preventDefault(); });
    // Una vez activado el arrastre, el dedo no debe desplazar la página
    grid.addEventListener('touchmove', function (ev) { if (_arrastreEtiqueta && _arrastreEtiqueta.activo && ev.cancelable) ev.preventDefault(); }, { passive: false });
    grid.addEventListener('click', function (ev) {
        var chip = ev.target.closest ? ev.target.closest('.sap-chip') : null;
        if (!chip) return;
        if (Date.now() - _ultimoArrastreEtiqueta < 450) { ev.preventDefault(); ev.stopPropagation(); return; }
        var panel = grid.closest('.sap-ac-panel');
        if (panel && panel.classList.contains('sap-modo-emoji')) {
            ev.preventDefault(); ev.stopPropagation();
            _abrirEmojiEtiqueta(chip, grid.id);
        }
    }, true);
}

function _prepararEdicionEtiquetas() {
    var sub = document.getElementById('submenuAgregarProducto');
    if (!sub || !document.getElementById('chipsEtiquetaPrincipal')) { setTimeout(_prepararEdicionEtiquetas, 300); return; }
    if (document.getElementById('sapModalEmojiEtiqueta')) return;

    _GRIDS_ETIQUETAS.forEach(function (gid) { var g = document.getElementById(gid); if (g) _prepararZonaEtiquetas(g); });

    // Botón "✏️ Editar emojis" al inicio de cada panel (Tipo, Tema, Ocasión)
    ['panelAcTipo', 'panelAcTema', 'panelAcEvento'].forEach(function (pid) {
        var panel = document.getElementById(pid);
        if (!panel) return;
        var fila = document.createElement('div');
        fila.className = 'sap-fila-editar-emojis';
        fila.innerHTML = '<button type="button" class="sap-btn-editar-emojis" aria-pressed="false">✏️ Editar emojis</button>' +
            '<span class="sap-nota sap-pista-arrastre">Mantén presionada una etiqueta para moverla.</span>';
        var btn = fila.querySelector('button');
        btn.addEventListener('click', function () {
            var on = panel.classList.toggle('sap-modo-emoji');
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            btn.textContent = on ? '✔ Listo' : '✏️ Editar emojis';
            fila.querySelector('.sap-pista-arrastre').textContent = on ? 'Toca una etiqueta para cambiarle el emoji.' : 'Mantén presionada una etiqueta para moverla.';
        });
        panel.insertBefore(fila, panel.firstChild);
    });

    var modal = document.createElement('div');
    modal.id = 'sapModalEmojiEtiqueta';
    modal.className = 'sap-modal-etiqueta';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML =
        '<div class="sap-modal-etiqueta-caja">' +
            '<h4 id="sapEmojiEtiquetaTitulo">Emoji de la etiqueta</h4>' +
            '<div class="sap-fila-titulo">' +
                '<input id="inputEmojiEtiqueta" class="panel-nombre-input sap-emoji-input" type="text" maxlength="12" autocomplete="off" aria-label="Emoji">' +
                '<p class="sap-nota" style="align-self:center;margin:0;">Elige uno de abajo o escribe el tuyo.</p>' +
            '</div>' +
            '<p class="sap-nota" id="sapEmojiEtiquetaSugNota">Los primeros con borde rosa son sugerencias según el nombre.</p>' +
            '<div class="sap-emoji-opciones" id="sapEmojiEtiquetaOpciones"></div>' +
            '<div class="panel-nombre-acciones">' +
                '<button type="button" class="panel-nombre-btn cancelar" id="btnRestaurarEmojiEtiqueta">Restaurar</button>' +
                '<button type="button" class="panel-nombre-btn cancelar" id="btnCancelarEmojiEtiqueta">Cancelar</button>' +
                '<button type="button" class="panel-nombre-btn guardar" id="btnGuardarEmojiEtiqueta">Guardar</button>' +
            '</div>' +
        '</div>';
    sub.appendChild(modal);
    document.getElementById('btnCancelarEmojiEtiqueta').addEventListener('click', _cerrarEmojiEtiqueta);
    document.getElementById('btnGuardarEmojiEtiqueta').addEventListener('click', function () { _guardarEmojiEtiqueta(false); });
    document.getElementById('btnRestaurarEmojiEtiqueta').addEventListener('click', function () { _guardarEmojiEtiqueta(true); });
    modal.addEventListener('click', function (ev) { if (ev.target === modal) _cerrarEmojiEtiqueta(); });
    document.getElementById('inputEmojiEtiqueta').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); _guardarEmojiEtiqueta(false); }
    });

    _leerAjustesLocales();
    _aplicarAjustesEtiquetas();
    _cargarAjustesEtiquetas();
}
_prepararEdicionEtiquetas();

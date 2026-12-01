// PROYECTO: Yesos Polo Kukúmita · Ruta: pwa/pwa-polo.js (carpeta pwa del repo). Se carga DESPUÉS de app.js.
// Registra el service worker y agrega el botón «📲 Instalar app» en el menú lateral (drawer). No toca nada de administración.
(function () {
    'use strict';

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw-polo.js', { scope: './' }).catch(function () { });
        });
    }

    var yaEnApp = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
    var evento = (window.__pwa && window.__pwa.evento) || null;
    addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); evento = e; });
    addEventListener('appinstalled', function () { evento = null; aviso('✅ Listo: busca «Yesos Polo Kukúmita» en tu pantalla de inicio.'); ocultarBoton(); });

    function aviso(m) { if (typeof mostrarToast === 'function') mostrarToast(m); }
    var boton = null;
    function ocultarBoton() { if (boton) boton.style.display = 'none'; }

    function ayuda(texto) {
        var fondo = document.createElement('div');
        fondo.style.cssText = 'position:fixed;inset:0;z-index:20000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px;';
        var caja = document.createElement('div');
        caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true');
        caja.style.cssText = 'background:#fff;color:#3b2f27;max-width:360px;width:100%;border-radius:16px;padding:18px 18px 14px;font:15px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);';
        var p = document.createElement('p'); p.style.margin = '0 0 14px'; p.textContent = texto;
        var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Entendido';
        b.style.cssText = 'width:100%;padding:11px;border:none;border-radius:10px;background:#5c4d43;color:#fff;font-weight:700;font-size:15px;cursor:pointer;';
        function cerrar() { fondo.remove(); }
        b.addEventListener('click', cerrar);
        fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
        caja.appendChild(p); caja.appendChild(b); fondo.appendChild(caja); document.body.appendChild(fondo);
    }

    // Espera un momento a que Chrome avise «se puede instalar» (a veces llega unos segundos después de cargar la página)
    function esperarEvento(ms) {
        return new Promise(function (ok) {
            if (evento) return ok(evento);
            var t = setTimeout(function () { removeEventListener('beforeinstallprompt', alLlegar); ok(null); }, ms);
            function alLlegar(e) { e.preventDefault(); evento = e; clearTimeout(t); removeEventListener('beforeinstallprompt', alLlegar); ok(e); }
            addEventListener('beforeinstallprompt', alLlegar);
        });
    }

    // Si Chrome NO ofrece instalar, casi siempre es porque el manifest, un ícono o el service worker no cargan.
    // Devuelve la lista de problemas encontrados (y los deja también en la consola, F12) para mostrarlos en pantalla.
    async function diagnosticar() {
        var problemas = [];
        try {
            if (location.protocol !== 'https:') problemas.push('la página no está en https');
            if (!('serviceWorker' in navigator)) problemas.push('este navegador no admite service workers');
            else {
                var reg = await navigator.serviceWorker.getRegistration();
                if (!reg) problemas.push('el service worker (sw-polo.js) no está registrado: revisa que el archivo esté en la raíz del repo');
            }
            var l = document.querySelector('link[rel="manifest"]');
            var r = await fetch(l.href, { cache: 'reload' });
            if (!r.ok) problemas.push('no carga el manifest (' + r.status + '): ' + l.href);
            else {
                var m = await r.json();
                await Promise.all((m.icons || []).map(function (ic) {
                    var u = new URL(ic.src, l.href).href;
                    return fetch(u, { cache: 'reload' }).then(function (x) {
                        if (!x.ok) problemas.push('falta el ícono ' + u.split('/').pop() + ' (' + x.status + ')');
                    }).catch(function () { problemas.push('no se pudo cargar el ícono ' + u.split('/').pop()); });
                }));
            }
        } catch (x) { problemas.push('no se pudo revisar el manifest'); }
        problemas.forEach(function (p) { console.warn('[Instalar app] ' + p); });
        return problemas;
    }

    async function instalar() {
        // Lo normal: se abre directamente el cuadro de instalación del navegador (Instalar / Cancelar)
        var e = evento || await esperarEvento(1500);
        if (e) {
            evento = null;
            try { await e.prompt(); await e.userChoice; } catch (x) { }
            return;
        }
        var problemas = await diagnosticar();
        var ua = navigator.userAgent || '';
        var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var otraApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|Messenger/i.test(ua);
        ayuda(ios ? 'En iPhone/iPad: abre esta página en Safari, toca Compartir (el cuadro con la flecha) y luego «Agregar a pantalla de inicio».'
            : otraApp ? 'Estás en el navegador interno de otra app (WhatsApp, Facebook, Instagram…) y ahí no se puede instalar. Toca ⋮ y elige «Abrir en Chrome».'
            : problemas.length ? 'No se puede instalar todavía. Motivo: ' + problemas.join('; ') + '.'
            : 'Tu navegador todavía no ofrece instalar la app en este momento. Recarga la página y vuelve a tocar «Instalar app». Si ya la instalaste antes, ábrela desde tu pantalla de inicio.');
    }

    function montarBoton() {
        if (yaEnApp) return;                                  // ya dentro de la app instalada no tiene sentido ofrecerlo
        var drawer = document.getElementById('drawer');
        if (!drawer || document.getElementById('btnInstalarApp')) return;
        boton = document.createElement('button');
        boton.type = 'button'; boton.id = 'btnInstalarApp'; boton.textContent = '📲 Instalar app';
        boton.style.cssText = 'display:block;width:calc(100% - 32px);margin:12px 16px;padding:12px;border:none;border-radius:12px;background:#5c4d43;color:#fff;font-size:15px;font-weight:700;cursor:pointer;';
        boton.addEventListener('click', instalar);
        var esp = drawer.querySelector('.drawer-espaciador');
        if (esp) drawer.insertBefore(boton, esp); else drawer.appendChild(boton);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarBoton); else montarBoton();
})();

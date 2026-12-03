/* Alumínio: interação das páginas públicas de efer.online (sem React, sem dependência).
   Mesmo comportamento do hub: o brilho do vidro segue o cursor, botões crescem com mola,
   cards ganham luz e inclinação, a barra escurece sobre seções escuras, seções entram
   com fade e os menus abrem a partir do botão. Anima sempre (pedido do Efer). */
(function () {
  "use strict";
  if (window.__aluminio) return; window.__aluminio = true;
  document.documentElement.classList.add("js");

  var BOTOES = ".glass.btn, .glass[data-mola]";
  var SUPERFICIES = ".card, [data-tilt]";
  var fino = matchMedia("(hover: hover) and (pointer: fine)").matches;

  function mola(el) {
    if (el._mola) return el._mola;
    var m = { x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0, tx: 0, ty: 0, ts: 1, rodando: false };
    function passo() {
      var k = 0.16, a = 0.74;
      m.vx = (m.vx + (m.tx - m.x) * k) * a; m.x += m.vx;
      m.vy = (m.vy + (m.ty - m.y) * k) * a; m.y += m.vy;
      m.vs = (m.vs + (m.ts - m.s) * k) * a; m.s += m.vs;
      var parado = Math.abs(m.tx - m.x) < 0.01 && Math.abs(m.ty - m.y) < 0.01 && Math.abs(m.ts - m.s) < 0.0005 &&
        Math.abs(m.vx) + Math.abs(m.vy) + Math.abs(m.vs) < 0.002;
      if (parado && m.ts === 1 && m.tx === 0 && m.ty === 0) {
        el.style.translate = ""; el.style.scale = ""; m.rodando = false; return;
      }
      el.style.translate = m.x.toFixed(2) + "px " + m.y.toFixed(2) + "px";
      el.style.scale = m.s.toFixed(4);
      requestAnimationFrame(passo);
    }
    m.ir = function () { if (!m.rodando) { m.rodando = true; requestAnimationFrame(passo); } };
    el._mola = m; return m;
  }

  // Hover com mouse
  if (fino) {
    var botao = null, sup = null;
    function soltarBotao() {
      if (!botao) return; botao.removeAttribute("data-hover");
      var m = mola(botao); m.tx = 0; m.ty = 0; m.ts = 1; m.ir(); botao = null;
    }
    function soltarSup() {
      if (!sup) return; sup.removeAttribute("data-hover");
      sup.style.setProperty("--rx", "0deg"); sup.style.setProperty("--ry", "0deg"); sup = null;
    }
    document.addEventListener("pointermove", function (e) {
      var alvo = e.target instanceof Element ? e.target : null;
      var b = alvo && alvo.closest(BOTOES);
      if (b && (b.disabled || b.getAttribute("aria-disabled") === "true")) b = null;
      if (b !== botao) { soltarBotao(); botao = b; if (b) b.setAttribute("data-hover", ""); }
      if (b) {
        var r = b.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        b.style.setProperty("--lg-x", (px * 100).toFixed(1) + "%");
        b.style.setProperty("--lg-y", (py * 100).toFixed(1) + "%");
        if (!b.hasAttribute("data-pressed")) { var m = mola(b); m.tx = (px - 0.5) * 7; m.ty = (py - 0.5) * 5; m.ts = 1.07; m.ir(); }
      }
      var s = alvo && alvo.closest(SUPERFICIES);
      if (s !== sup) { soltarSup(); sup = s; if (s) s.setAttribute("data-hover", ""); }
      if (s) {
        var q = s.getBoundingClientRect();
        var qx = (e.clientX - q.left) / q.width, qy = (e.clientY - q.top) / q.height;
        s.style.setProperty("--x", (e.clientX - q.left).toFixed(0) + "px");
        s.style.setProperty("--y", (e.clientY - q.top).toFixed(0) + "px");
        var f = s.hasAttribute("data-tilt") ? Number(s.getAttribute("data-tilt")) || 3 : (q.width > 700 ? 1.6 : 3);
        s.style.setProperty("--rx", ((qx - 0.5) * f).toFixed(2) + "deg");
        s.style.setProperty("--ry", ((0.5 - qy) * f).toFixed(2) + "deg");
      }
    }, { passive: true });
    document.addEventListener("pointerout", function (e) { if (!e.relatedTarget) { soltarBotao(); soltarSup(); } }, { passive: true });
  }

  // Toque: brilho no ponto do toque e mola curta
  document.addEventListener("pointerdown", function (e) {
    var b = e.target instanceof Element && e.target.closest(BOTOES);
    if (!b) return;
    var r = b.getBoundingClientRect();
    b.style.setProperty("--lg-x", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
    b.style.setProperty("--lg-y", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
    b.setAttribute("data-pressed", "");
    var m = mola(b); m.ts = 1.1; m.rodando = false; m.ir();
    var up = function () {
      b.removeAttribute("data-pressed"); m.ts = fino && b.hasAttribute("data-hover") ? 1.07 : 1; m.ir();
      removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }, { passive: true });

  // Barra flutuante escurece sobre .sec-dark
  function navAdaptativa() {
    var nav = document.querySelector(".nav-wrap"); if (!nav) return;
    var pend = false;
    function conferir() {
      pend = false;
      var els = document.elementsFromPoint(innerWidth / 2, 38);
      var escuro = els.some(function (el) { return el.closest && el.closest(".sec-dark") && !el.closest(".nav-wrap"); });
      nav.classList.toggle("nav-dark", escuro);
      if (escuro) nav.setAttribute("data-theme", "dark"); else nav.removeAttribute("data-theme");
    }
    function agendar() { if (!pend) { pend = true; requestAnimationFrame(conferir); } }
    addEventListener("scroll", agendar, { passive: true }); addEventListener("resize", agendar, { passive: true });
    conferir();
  }

  // Entrada das seções
  function reveal() {
    var els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) { els.forEach(function (el) { el.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function (el) { io.observe(el); });
  }

  // Menus: <button data-menu="id"> abre <div class="menu glass" id="id">
  function menus() {
    var aberto = null, dono = null;
    function fechar(foco) {
      if (!aberto) return; aberto.removeAttribute("data-open");
      if (dono) { dono.setAttribute("aria-expanded", "false"); if (foco) dono.focus(); }
      aberto = null; dono = null;
    }
    document.addEventListener("click", function (e) {
      var t = e.target instanceof Element ? e.target : null; if (!t) return;
      var btn = t.closest("[data-menu]");
      if (btn) {
        var m = document.getElementById(btn.getAttribute("data-menu"));
        if (!m) return;
        if (aberto === m) { fechar(); return; }
        fechar(); aberto = m; dono = btn; m.setAttribute("data-open", ""); btn.setAttribute("aria-expanded", "true");
        var it = m.querySelector("a,button"); if (it) setTimeout(function () { it.focus(); }, 30);
        return;
      }
      if (aberto && !t.closest(".menu")) fechar();
      else if (aberto && t.closest(".menu a")) fechar();
    });
    document.addEventListener("keydown", function (e) {
      if (!aberto) return;
      var itens = Array.prototype.slice.call(aberto.querySelectorAll("a,button"));
      var i = itens.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); fechar(true); }
      else if (e.key === "ArrowDown") { e.preventDefault(); itens[(i + 1) % itens.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); itens[(i - 1 + itens.length) % itens.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); itens[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); itens[itens.length - 1].focus(); }
    });
  }

  function iniciar() { navAdaptativa(); reveal(); menus(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();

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

  function reveal() {
    var els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) { els.forEach(function (el) { el.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function (el) { io.observe(el); });
  }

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

  function visor() {
    var EXT = /\.(webp|png|jpe?g|gif|avif)(\?[^#]*)?(#.*)?$/i;
    var ov = null, palco, img, leg, pct, bAnt, bProx, cont, barra;
    var lista = [], idx = 0, s = 1, x = 0, y = 0, origem = null, focoAntes = null, aberto = false;
    var ptrs = new Map(), gesto = null, moveu = false;
    var ICONES = {
      ant: '<path d="M15 5l-7 7 7 7"/>', prox: '<path d="M9 5l7 7-7 7"/>',
      menos: '<path d="M5 12h14"/>', mais: '<path d="M12 5v14M5 12h14"/>', fechar: '<path d="M6 6l12 12M18 6L6 18"/>'
    };
    function eLink(a) {
      return a && a.matches("a[href]") && !a.hasAttribute("download") && !a.hasAttribute("data-sem-visor") &&
        !(a.target && a.target !== "_self") && EXT.test(a.getAttribute("href"));
    }
    function botao(nome, rotulo) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "visor-b"; b.setAttribute("aria-label", rotulo); b.title = rotulo;
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONES[nome] + "</svg>";
      return b;
    }
    function montar() {
      ov = document.createElement("div");
      ov.className = "visor"; ov.hidden = true;
      ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Imagem ampliada");
      palco = document.createElement("div"); palco.className = "visor-palco";
      img = document.createElement("img"); img.className = "visor-img"; img.alt = ""; img.draggable = false;
      palco.appendChild(img);
      leg = document.createElement("p"); leg.className = "visor-leg"; leg.id = "visor-leg";
      barra = document.createElement("div"); barra.className = "visor-barra glass";
      bAnt = botao("ant", "Imagem anterior");
      var bMenos = botao("menos", "Diminuir zoom");
      pct = document.createElement("button"); pct.type = "button"; pct.className = "visor-b visor-pct"; pct.title = "Tamanho original"; pct.setAttribute("aria-label", "Voltar ao tamanho original");
      var bMais = botao("mais", "Aumentar zoom");
      bProx = botao("prox", "Próxima imagem");
      cont = document.createElement("span"); cont.className = "visor-cont";
      var sep = document.createElement("span"); sep.className = "visor-sep";
      var bFechar = botao("fechar", "Fechar"); bFechar.classList.add("visor-fechar");
      [bAnt, cont, bProx, sep.cloneNode(), bMenos, pct, bMais, sep, bFechar].forEach(function (n) { barra.appendChild(n); });
      ov.appendChild(palco); ov.appendChild(leg); ov.appendChild(barra);
      document.body.appendChild(ov);
      ov.setAttribute("aria-describedby", "visor-leg");
      bAnt.addEventListener("click", function () { ir(-1); });
      bProx.addEventListener("click", function () { ir(1); });
      bMenos.addEventListener("click", function () { zoomCentro(s / 1.5); });
      bMais.addEventListener("click", function () { zoomCentro(s * 1.5); });
      pct.addEventListener("click", function () { s = 1; x = 0; y = 0; aplicar(); });
      bFechar.addEventListener("click", fechar);
      ov.addEventListener("wheel", function (e) {
        e.preventDefault();
        var d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        zoomEm(s * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY, true);
      }, { passive: false });
      ov.addEventListener("dblclick", function (e) {
        var r = img.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        if (s > 1.01) { s = 1; x = 0; y = 0; aplicar(); } else zoomEm(2.5, e.clientX, e.clientY);
      });
      ov.addEventListener("pointerdown", baixo);
      ov.addEventListener("pointermove", mover);
      ov.addEventListener("pointerup", soltar);
      ov.addEventListener("pointercancel", soltar);
      document.addEventListener("keydown", function (e) { if (aberto) teclas(e); });
    }
    function centro() { var r = palco.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    function limitar() {
      var w = img.offsetWidth, h = img.offsetHeight;
      var mx = Math.max(0, (w * s - innerWidth) / 2 + w * 0.08), my = Math.max(0, (h * s - innerHeight) / 2 + h * 0.08);
      if (s <= 1) { mx = 0; my = 0; }
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    }
    function aplicar(semLimite) {
      if (!semLimite) limitar();
      img.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) scale(" + s.toFixed(4) + ")";
      pct.textContent = Math.round(s * 100) + "%";
      ov.toggleAttribute("data-zoom", s > 1.01);
    }
    function zoomEm(ns, cx, cy, rapido) {
      ns = Math.max(1, Math.min(6, ns));
      var c = centro(), ux = (cx - c.x - x) / s, uy = (cy - c.y - y) / s;
      s = ns; x = cx - c.x - ux * s; y = cy - c.y - uy * s;
      if (rapido) ov.classList.add("visor-arrastando");
      aplicar();
      if (rapido) { clearTimeout(zoomEm.t); zoomEm.t = setTimeout(function () { ov.classList.remove("visor-arrastando"); }, 120); }
    }
    function zoomCentro(ns) { var c = centro(); zoomEm(ns, c.x, c.y); }
    function baixo(e) {
      if (e.target.closest(".visor-barra")) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { ov.setPointerCapture(e.pointerId); } catch (er) { }
      moveu = false;
      if (ptrs.size === 2) {
        var p = Array.from(ptrs.values());
        gesto = { tipo: "pinca", d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), s: s, mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2, x: x, y: y };
      } else if (ptrs.size === 1) {
        gesto = { tipo: s > 1.01 ? "arrasto" : "passe", x0: e.clientX, y0: e.clientY, x: x, y: y, alvo: e.target };
      }
    }
    function mover(e) {
      if (!ptrs.has(e.pointerId) || !gesto) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (gesto.tipo === "pinca" && ptrs.size >= 2) {
        var p = Array.from(ptrs.values());
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
        var c = centro(), ns = Math.max(1, Math.min(6, gesto.s * d / gesto.d));
        var ux = (gesto.mx - c.x - gesto.x) / gesto.s, uy = (gesto.my - c.y - gesto.y) / gesto.s;
        s = ns; x = mx - c.x - ux * s; y = my - c.y - uy * s;
        moveu = true; ov.classList.add("visor-arrastando"); aplicar();
        return;
      }
      var dx = e.clientX - gesto.x0, dy = e.clientY - gesto.y0;
      if (Math.abs(dx) + Math.abs(dy) > 6) moveu = true;
      if (!moveu) return;
      ov.classList.add("visor-arrastando");
      if (gesto.tipo === "arrasto") { x = gesto.x + dx; y = gesto.y + dy; aplicar(); }
      else if (gesto.tipo === "passe" && lista.length > 1) { x = dx * 0.6; y = 0; aplicar(true); }
    }
    function soltar(e) {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      var g = gesto;
      if (ptrs.size) { var q = Array.from(ptrs.values())[0]; gesto = { tipo: s > 1.01 ? "arrasto" : "passe", x0: q.x, y0: q.y, x: x, y: y }; moveu = true; return; }
      gesto = null; ov.classList.remove("visor-arrastando");
      if (!g) return;
      if (g.tipo === "passe" && moveu) {
        var dx = e.clientX - g.x0;
        if (Math.abs(dx) > 70 && lista.length > 1) { ir(dx < 0 ? 1 : -1); return; }
        x = 0; y = 0; aplicar(); return;
      }
      if (!moveu && e.type === "pointerup" && g.alvo && g.alvo !== img && !g.alvo.closest(".visor-barra")) fechar();
    }
    function teclas(e) {
      if (e.key === "Escape") { e.preventDefault(); fechar(); }
      else if (e.key === "ArrowLeft" && lista.length > 1) { e.preventDefault(); ir(-1); }
      else if (e.key === "ArrowRight" && lista.length > 1) { e.preventDefault(); ir(1); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomCentro(s * 1.5); }
      else if (e.key === "-") { e.preventDefault(); zoomCentro(s / 1.5); }
      else if (e.key === "0") { e.preventDefault(); s = 1; x = 0; y = 0; aplicar(); }
      else if (e.key === "Tab") {
        var f = Array.from(barra.querySelectorAll("button:not([disabled])"));
        var i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    }
    function legenda(a) {
      var id = a.getAttribute("aria-labelledby"), el = id && document.getElementById(id);
      var t = el ? el.textContent : a.getAttribute("aria-label") || a.title || (a.querySelector("img") && a.querySelector("img").alt) || "";
      return t.replace(/\s+/g, " ").trim();
    }
    function miniatura(a) { var m = a.querySelector("img"); return (m || a).getBoundingClientRect(); }
    function mostrar(i, voo) {
      idx = (i + lista.length) % lista.length;
      var a = lista[idx]; origem = a;
      s = 1; x = 0; y = 0;
      var t = legenda(a);
      leg.textContent = t; leg.hidden = !t;
      img.alt = t;
      cont.textContent = lista.length > 1 ? (idx + 1) + " de " + lista.length : "";
      [bAnt, bProx, cont].forEach(function (n) { n.hidden = lista.length < 2; });
      barra.querySelectorAll(".visor-sep")[0].hidden = lista.length < 2;
      ov.classList.add("visor-arrastando");
      img.style.transform = "translate(0px,0px) scale(0.96)"; img.style.opacity = "0";
      img.src = a.href;
      var pronto = function () {
        if (origem !== a) return;
        if (voo) {
          var r1 = miniatura(a), r2 = img.getBoundingClientRect();
          if (r1.width && r2.width) {
            img.style.transform = "translate(" + (r1.left + r1.width / 2 - (r2.left + r2.width / 2)).toFixed(1) + "px," +
              (r1.top + r1.height / 2 - (r2.top + r2.height / 2)).toFixed(1) + "px) scale(" + (r1.width / r2.width).toFixed(4) + ")";
          }
        }
        img.style.opacity = "1";
        void img.offsetWidth;
        ov.classList.remove("visor-arrastando");
        aplicar();
      };
      (img.decode ? img.decode() : Promise.resolve()).then(pronto, pronto);
      [1, -1].forEach(function (d) { if (lista.length > 1) { var p = new Image(); p.src = lista[(idx + d + lista.length) % lista.length].href; } });
    }
    function ir(d) { if (lista.length > 1) mostrar(idx + d, false); }
    function abrir(a) {
      if (!ov) montar();
      lista = Array.from(document.querySelectorAll("a[href]")).filter(eLink);
      if (lista.indexOf(a) < 0) lista = [a];
      focoAntes = document.activeElement;
      ov.hidden = false; aberto = true;
      document.documentElement.classList.add("visor-trava");
      void ov.offsetWidth;
      ov.setAttribute("data-aberto", "");
      mostrar(lista.indexOf(a), true);
      ov.querySelector(".visor-fechar").focus({ preventScroll: true });
    }
    function fechar() {
      if (!aberto) return; aberto = false;
      ptrs.clear(); gesto = null;
      var a = origem, r1 = a && miniatura(a), r2 = img.getBoundingClientRect();
      ov.classList.remove("visor-arrastando");
      if (r1 && r1.width && r1.bottom > 0 && r1.top < innerHeight && r2.width) {
        var k = r1.width / (r2.width / s);
        img.style.transform = "translate(" + (r1.left + r1.width / 2 - (r2.left + r2.width / 2) + x).toFixed(1) + "px," +
          (r1.top + r1.height / 2 - (r2.top + r2.height / 2) + y).toFixed(1) + "px) scale(" + k.toFixed(4) + ")";
      } else img.style.opacity = "0";
      ov.removeAttribute("data-aberto");
      document.documentElement.classList.remove("visor-trava");
      setTimeout(function () { if (!aberto) { ov.hidden = true; img.removeAttribute("src"); } }, 340);
      if (focoAntes && focoAntes.focus) focoAntes.focus({ preventScroll: true });
    }
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target instanceof Element && e.target.closest("a[href]");
      if (!a || !eLink(a)) return;
      e.preventDefault();
      abrir(a);
    });
  }

  function iniciar() { navAdaptativa(); reveal(); menus(); visor(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();

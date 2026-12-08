/* Rumba Bogotá — lógica del sitio (JavaScript sin frameworks) */
(function () {
  "use strict";

  var ZONA_HORARIA = "America/Bogota";
  var GENEROS = [
    { clave: "salsa", corta: "Salsa", larga: "Salsa (incluye salsa brava, son, timba, boogaloo)" },
    { clave: "currulao", corta: "Currulao y Pacífico", larga: "Currulao y Pacífico (marimba, chirimía)" },
    { clave: "andina", corta: "Andina", larga: "Andina colombiana (bambuco, pasillo, carranga)" },
    { clave: "cumbia", corta: "Cumbia", larga: "Cumbia" },
    { clave: "caribe", corta: "Folclor caribe", larga: "Folclor caribe (porro, fandango, bullerengue, chandé, champeta, vallenato tradicional, gaitas)" }
  ];
  var GEN = {};
  GENEROS.forEach(function (g) { GEN[g.clave] = g; });
  var DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var ZONAS_ORDEN = ["Chapinero", "Centro", "Teusaquillo", "Usaquén", "Norte", "Sur", "Occidente"];
  var CLAVE_FAVS = "rumba-bogota:favoritos";
  var REPO_ISSUES = "https://github.com/edgarhelou-del/rumba-bogota/issues/new";
  /* Canal alterno para sugerencias. null = solo GitHub.
     Ejemplos: { tipo: "email", valor: "hola@ejemplo.com" } o { tipo: "whatsapp", valor: "573001234567" } */
  var CONTACTO_ALTERNATIVO = { tipo: 'email', valor: 'edgarhelou@gmail.com' };

  var estado = {
    bares: [], eventos: [], porId: {}, hoy: null, diaHoy: null, actualizado: null,
    errorBares: false, errorEventos: false, favs: leerFavs()
  };
  var filtros = { genero: "", zona: "", dia: "", sinCover: false, texto: "", soloFavs: false };

  /* ---------- Utilidades ---------- */
  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function texto(v) { return typeof v === "string" && v.trim() !== "" ? v.trim() : null; }
  function urlSegura(u) {
    if (typeof u !== "string") return null;
    try { var x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; }
    catch (e) { return null; }
  }
  function normalizar(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function normDia(d) {
    var n = normalizar(d).trim();
    for (var i = 0; i < DIAS.length; i++) if (normalizar(DIAS[i]) === n) return DIAS[i];
    return null;
  }
  function mayus(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function semilla(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ---------- Fechas (zona America/Bogota) ---------- */
  function hoyBogota() {
    var o = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return o.year + "-" + o.month + "-" + o.day;
  }
  function aUTC(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  function sumarDias(iso, n) { return new Date(aUTC(iso) + n * 86400000).toISOString().slice(0, 10); }
  function diaSemana(iso) { return DIAS[new Date(aUTC(iso)).getUTCDay()]; }
  function diferencia(a, b) { return Math.round((aUTC(b) - aUTC(a)) / 86400000); }
  /* "viernes 12 de diciembre" */
  function fechaLarga(iso, conAnio) {
    var t = aUTC(iso); if (isNaN(t)) return "";
    var d = new Date(t);
    return DIAS[d.getUTCDay()] + " " + d.getUTCDate() + " de " + MESES[d.getUTCMonth()] + (conAnio ? " de " + d.getUTCFullYear() : "");
  }
  function fechaRelativa(iso) {
    var n = diferencia(estado.hoy, iso);
    if (n === 0) return "hoy";
    if (n === 1) return "mañana";
    return fechaLarga(iso);
  }
  function etiquetaFecha(iso) {
    var n = diferencia(estado.hoy, iso);
    return n === 0 ? "Hoy, " + fechaLarga(iso) : n === 1 ? "Mañana, " + fechaLarga(iso) : mayus(fechaLarga(iso));
  }
  /* "21:00" -> "9:00 p. m." */
  function hora(h) {
    var m = /^(\d{1,2}):(\d{2})/.exec(h || ""); if (!m) return null;
    var H = +m[1]; return (H % 12 === 0 ? 12 : H % 12) + ":" + m[2] + " " + (H >= 12 && H < 24 ? "p. m." : "a. m.");
  }
  function precio(p) {
    if (typeof p === "number" && isFinite(p)) return p === 0 ? "Entrada libre" : "$" + Math.round(p).toLocaleString("es-CO");
    return texto(p);
  }
  function fechaHoraActualizado(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return null;
    var p = {};
    new Intl.DateTimeFormat("es-CO", { timeZone: ZONA_HORARIA, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p.weekday + " " + p.day + " de " + p.month + " de " + p.year + " a las " + hora(p.hour + ":" + p.minute);
  }

  /* ---------- Datos derivados ---------- */
  function generosDe(b) { return (Array.isArray(b && b.generos) ? b.generos : []).filter(function (g) { return GEN[g]; }); }
  function ordenDia(d) { var i = DIAS.indexOf(d); return i === 0 ? 7 : i; }
  function fijaDe(b) {
    return (Array.isArray(b && b.programacion_fija) ? b.programacion_fija : [])
      .map(function (p) { return p && { dia: normDia(p.dia), descripcion: texto(p.descripcion) }; })
      .filter(function (p) { return p && p.dia; })
      .sort(function (a, c) { return ordenDia(a.dia) - ordenDia(c.dia); });
  }
  function fijaEl(b, dia) { return fijaDe(b).filter(function (p) { return p.dia === dia; }); }
  function eventosDe(id) { return estado.eventos.filter(function (e) { return e.bar_id === id; }); }
  function tieneMusicaEn(b, fecha) {
    return fijaEl(b, diaSemana(fecha)).length > 0 || estado.eventos.some(function (e) { return e.bar_id === b.id && e.fecha === fecha; });
  }
  function esSinCover(b) {
    var c = normalizar(b.cover);
    return /sin cover|entrada libre|gratis|no cobra/.test(c);
  }
  function ordenarEventos(a, b) {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    var ha = a.hora || "99", hb = b.hora || "99";
    return ha < hb ? -1 : ha > hb ? 1 : 0;
  }
  /* Fechas (próximos 7 días) que cubre el filtro "¿Cuándo?" */
  function fechasDelFiltro(v) {
    var out = [], i, f;
    if (!v) return null;
    if (v === "hoy") return [estado.hoy];
    if (v === "manana") return [sumarDias(estado.hoy, 1)];
    if (v === "finde") {
      for (i = 0; i < 7; i++) {
        f = sumarDias(estado.hoy, i);
        var d = diaSemana(f);
        if (d === "viernes" || d === "sábado" || d === "domingo") { out.push(f); if (d === "domingo") break; }
      }
      return out;
    }
    for (i = 0; i < 7; i++) { f = sumarDias(estado.hoy, i); if (diaSemana(f) === v) return [f]; }
    return [];
  }

  /* ---------- Favoritos ---------- */
  function leerFavs() {
    try { var v = JSON.parse(localStorage.getItem(CLAVE_FAVS) || "[]"); return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : []; }
    catch (e) { return []; }
  }
  function guardarFavs() {
    try { localStorage.setItem(CLAVE_FAVS, JSON.stringify(estado.favs)); } catch (e) { /* modo privado o sin espacio: se mantiene en memoria */ }
  }
  function esFav(id) { return estado.favs.indexOf(id) >= 0; }
  function alternarFav(id) {
    var b = estado.porId[id]; if (!b) return;
    if (esFav(id)) estado.favs = estado.favs.filter(function (x) { return x !== id; });
    else estado.favs.push(id);
    guardarFavs();
    avisar(esFav(id) ? "Guardaste " + (b.nombre || "el bar") + " en favoritos." : "Quitaste " + (b.nombre || "el bar") + " de favoritos.");
    if (filtros.soloFavs && !estado.favs.length) filtros.soloFavs = false;
    $$('[data-fav="' + cssEsc(id) + '"]').forEach(pintarCorazon);
    var fb = $("#ficha-guardar"); if (fb.getAttribute("data-id") === id) pintarCorazonFicha(id);
    pintarFlotante();
    if (filtros.soloFavs) pintarGrilla();
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }
  function pintarCorazon(btn) {
    var id = btn.getAttribute("data-fav"), b = estado.porId[id], on = esFav(id);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", (on ? "Quitar de favoritos: " : "Guardar en favoritos: ") + ((b && b.nombre) || "bar"));
  }
  function pintarCorazonFicha(id) {
    var on = esFav(id), btn = $("#ficha-guardar");
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.querySelector("span").textContent = on ? "Guardado" : "Guardar";
  }
  function pintarFlotante() {
    var btn = $("#ver-favoritos"), n = estado.favs.filter(function (id) { return estado.porId[id]; }).length;
    btn.hidden = n === 0 && !filtros.soloFavs;
    $("#ver-favoritos-texto").textContent = filtros.soloFavs ? "Ver todos los bares" : "Ver favoritos (" + n + ")";
  }
  var temporizadorAviso;
  function avisar(msg) {
    var a = $("#aviso"); a.textContent = msg; a.classList.add("ver");
    clearTimeout(temporizadorAviso); temporizadorAviso = setTimeout(function () { a.classList.remove("ver"); }, 2400);
  }

  /* ---------- Arte generativo (SVG propio por género) ---------- */
  var PALETAS = {
    salsa: [["#fde5e1", "#e2553a", "#8c1c2b", "#f2a541"], ["#fff0d9", "#d94e2b", "#5b1a3a", "#f0b13b"], ["#fde2ea", "#c8304a", "#3d2a5c", "#ff9e6d"]],
    currulao: [["#dcf0e6", "#1d6e52", "#3fa37c", "#8b5a2b"], ["#e6f2ea", "#0f5c4a", "#6bbf8e", "#a0672e"], ["#f0ede0", "#2c7a4b", "#1f4e5f", "#b5783a"]],
    andina: [["#fbefd0", "#c98a1b", "#6b7f3a", "#e9c46a"], ["#f3ecdf", "#8d6e3f", "#4f6b3a", "#e7a83e"], ["#e9f0f4", "#5a7d4a", "#2f4f5f", "#f0c75e"]],
    cumbia: [["#f6e3f4", "#e4572e", "#8a2f8f", "#f3a712"], ["#fff1e0", "#d6336c", "#f08c00", "#5f3dc4"], ["#fbe9e3", "#c2255c", "#1c7c7d", "#f6b93b"]],
    caribe: [["#dceefa", "#11618f", "#4fa3d1", "#f4b942"], ["#e3f6f2", "#0b7a75", "#5cc8b8", "#f28c38"], ["#fdf3dc", "#1d5fa8", "#6fb1e0", "#e85d3f"]],
    ninguno: [["#efecea", "#8a8590", "#c9c4cc", "#5e5964"]]
  };
  function arte(genero, s, clase) {
    var g = PALETAS[genero] ? genero : "ninguno", r = semilla(s), i, out = "";
    var rnd = function (n) { r = (Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return r % n; };
    var p = PALETAS[g][rnd(PALETAS[g].length)], variante = rnd(3);
    out += '<rect width="400" height="300" fill="' + p[0] + '"/>';
    if (g === "salsa" && variante === 1) { // abanico de rayos, como un disco que gira
      var ox = 100 + rnd(200), n2 = 18;
      for (i = 0; i < n2; i++) {
        var a1 = Math.PI * i / n2, a2 = Math.PI * (i + 1) / n2;
        out += '<path d="M' + ox + ' 300 L' + (ox + 600 * Math.cos(Math.PI + a1)) + ' ' + (300 + 600 * Math.sin(Math.PI + a1)) + ' L' + (ox + 600 * Math.cos(Math.PI + a2)) + ' ' + (300 + 600 * Math.sin(Math.PI + a2)) + 'Z" fill="' + (i % 2 ? p[1] : p[0]) + '"/>';
      }
      out += '<circle cx="' + ox + '" cy="300" r="70" fill="' + p[2] + '"/><circle cx="' + ox + '" cy="300" r="16" fill="' + p[3] + '"/>';
    } else if (g === "salsa" && variante === 2) { // franjas diagonales y golpes de clave
      out += '<g transform="rotate(-24 200 150)">';
      for (i = -4; i < 12; i++) out += '<rect x="-200" y="' + (i * 46) + '" width="800" height="22" fill="' + (i % 3 === 0 ? p[2] : p[1]) + '"/>';
      out += "</g>";
      [0, 1.5, 3, 5, 6].forEach(function (k) { out += '<circle cx="' + (50 + k * 50) + '" cy="' + (150 + rnd(20) - 10) + '" r="17" fill="' + p[3] + '" stroke="' + p[0] + '" stroke-width="6"/>'; });
    } else if (g === "salsa") { // discos y campana de trompeta
      var cx = 120 + rnd(160), cy = 110 + rnd(80);
      for (i = 7; i > 0; i--) out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (i * 26) + '" fill="' + (i % 2 ? p[1] : p[0]) + '" opacity="' + (i % 2 ? 0.9 : 1) + '"/>';
      out += '<circle cx="' + cx + '" cy="' + cy + '" r="14" fill="' + p[2] + '"/>';
      for (i = 0; i < 5; i++) out += '<circle cx="' + (40 + [0, 1, 2, 5, 6][i] * 48) + '" cy="272" r="9" fill="' + p[3] + '"/>';
    } else if (g === "currulao") { // teclas de marimba
      var n = 9, w = 30, gap = 10, x0 = (400 - (n * w + (n - 1) * gap)) / 2;
      out += '<rect x="0" y="210" width="400" height="12" fill="' + p[3] + '"/>';
      for (i = 0; i < n; i++) {
        var h = 150 - i * 10 - rnd(10);
        out += '<rect x="' + (x0 + i * (w + gap)) + '" y="' + (216 - h) + '" width="' + w + '" height="' + h + '" rx="6" fill="' + (i % 3 === 0 ? p[2] : p[1]) + '"/>';
      }
      out += '<rect x="0" y="246" width="400" height="12" fill="' + p[3] + '" opacity=".7"/>';
    } else if (g === "andina") { // cordilleras y sol
      out += '<circle cx="' + (250 + rnd(90)) + '" cy="88" r="44" fill="' + p[3] + '"/>';
      [[p[2], 170, 150], [p[1], 215, 120], [p[2], 260, 90]].forEach(function (c) { // capas de picos, de atrás hacia adelante
        var x = -60 + rnd(40), pts = "";
        while (x < 420) { var w = c[2] + rnd(60); pts += '<polygon points="' + x + ",300 " + (x + w / 2) + "," + (c[1] - w * 0.55 - rnd(30)) + " " + (x + w) + ',300" fill="' + c[0] + '"/>'; x += w * 0.6; }
        out += pts;
      });
    } else if (g === "cumbia") { // vuelos de pollera y velas
      var cols = [p[1], p[3], p[2], p[0]];
      for (i = 0; i < 6; i++) {
        var y = 90 + i * 40, a = 14 + rnd(10), d = "M0 " + y;
        for (var x2 = 0; x2 <= 400; x2 += 50) d += " Q" + (x2 + 25) + " " + (y + (x2 / 50 % 2 ? -a : a)) + " " + (x2 + 50) + " " + y;
        out += '<path d="' + d + ' L400 300 L0 300Z" fill="' + cols[i % 4] + '"/>';
      }
      for (i = 0; i < 3; i++) {
        var vx = 70 + i * 120 + rnd(30);
        out += '<rect x="' + (vx - 6) + '" y="34" width="12" height="44" rx="3" fill="#fff"/><path d="M' + vx + ' 12 q10 12 0 20 q-10 -8 0 -20z" fill="' + p[3] + '"/>';
      }
    } else if (g === "caribe") { // sol y olas
      out += '<circle cx="' + (90 + rnd(220)) + '" cy="110" r="58" fill="' + p[3] + '"/>';
      for (i = 0; i < 5; i++) {
        var yy = 170 + i * 28, dd = "M0 " + yy;
        for (var x3 = 0; x3 <= 400; x3 += 40) dd += " q20 " + (i % 2 ? -14 : 14) + " 40 0";
        out += '<path d="' + dd + ' L400 300 L0 300Z" fill="' + (i % 2 ? p[2] : p[1]) + '"/>';
      }
    } else {
      for (i = 0; i < 16; i++) out += '<rect x="' + (i * 25) + '" y="' + (120 + rnd(60)) + '" width="12" height="80" rx="6" fill="' + p[i % 2 ? 2 : 1] + '"/>';
    }
    return '<svg class="' + (clase || "arte") + '" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + out + "</svg>";
  }

  /* ---------- Íconos de categorías ---------- */
  var IC = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var ICONOS = {
    salsa: '<svg ' + IC + '><path d="M7 4h10l-1.5 16h-7z"/><path d="M7.6 9h8.8M8.3 15h7.4"/></svg>',
    currulao: '<svg ' + IC + '><path d="M3 18h18M3 21h18"/><rect x="4" y="5" width="3" height="11" rx="1"/><rect x="9" y="7" width="3" height="9" rx="1"/><rect x="14" y="9" width="3" height="7" rx="1"/><path d="M19.5 11v5"/></svg>',
    andina: '<svg ' + IC + '><path d="M2 20l6-10 4 6 3-4 7 8z"/><circle cx="17" cy="6" r="2.2"/></svg>',
    cumbia: '<svg ' + IC + '><path d="M9 10h3v11H9zM14 13h3v8h-3z"/><path d="M10.5 3.5c1.4 1.6 1.4 3.4 0 4.5-1.4-1.1-1.4-2.9 0-4.5zM15.5 6.5c1.2 1.4 1.2 2.9 0 3.8-1.2-.9-1.2-2.4 0-3.8z"/></svg>',
    caribe: '<svg ' + IC + '><circle cx="12" cy="8" r="3.5"/><path d="M2 16c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/></svg>',
    hoy: '<svg ' + IC + '><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor"/></svg>',
    finde: '<svg ' + IC + '><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/><path d="M17 3v3M15.5 4.5h3"/></svg>',
    sincover: '<svg ' + IC + '><path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 0 0-4V5H3z" transform="translate(0 1.5)"/><path d="M4 20 20 4"/></svg>'
  };
  var CATEGORIAS = [
    { id: "g-salsa", etiqueta: "Salsa", icono: "salsa" },
    { id: "g-currulao", etiqueta: "Currulao y Pacífico", icono: "currulao" },
    { id: "g-andina", etiqueta: "Andina", icono: "andina" },
    { id: "g-cumbia", etiqueta: "Cumbia", icono: "cumbia" },
    { id: "g-caribe", etiqueta: "Folclor caribe", icono: "caribe" },
    { id: "d-hoy", etiqueta: "Hoy", icono: "hoy" },
    { id: "d-finde", etiqueta: "Este fin de semana", icono: "finde" },
    { id: "sincover", etiqueta: "Sin cover", icono: "sincover" }
  ];
  function categoriaActiva(c) {
    if (c.id.indexOf("g-") === 0) return filtros.genero === c.id.slice(2);
    if (c.id.indexOf("d-") === 0) return filtros.dia === c.id.slice(2);
    return filtros.sinCover;
  }

  /* ---------- Carga ---------- */
  function cargar(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  function iniciar() {
    estado.hoy = hoyBogota();
    estado.diaHoy = diaSemana(estado.hoy);
    $("#hoy-fecha").textContent = fechaLarga(estado.hoy);

    Promise.all([
      cargar("data/bares.json").catch(function () { estado.errorBares = true; return []; }),
      cargar("data/eventos.json").catch(function () { estado.errorEventos = true; return null; })
    ]).then(function (res) {
      var bares = Array.isArray(res[0]) ? res[0] : (res[0] && Array.isArray(res[0].bares) ? res[0].bares : []);
      estado.bares = bares.filter(function (b) { return b && texto(b.id); })
        .sort(function (a, b) { return normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"); });
      estado.bares.forEach(function (b) { estado.porId[b.id] = b; });
      var ev = res[1];
      if (ev && Array.isArray(ev.eventos)) {
        estado.actualizado = texto(ev.actualizado);
        estado.eventos = ev.eventos.filter(function (e) { return e && /^\d{4}-\d{2}-\d{2}$/.test(e.fecha || "") && e.fecha >= estado.hoy; }).sort(ordenarEventos);
      } else if (ev !== null) estado.errorEventos = true;

      prepararControles();
      pintarHoy();
      pintarSemana();
      pintarGrilla();
      pintarFlotante();
      pintarPie();
      if (location.hash === "#sugerir") {
        history.replaceState(null, "", location.pathname + location.search);
        abrirSugerir(null);
      } else if (/^#bar-/.test(location.hash)) {
        history.replaceState(null, "", location.href);
        abrirDesdeHash();
      }
    });
  }

  /* ---------- Controles de filtro ---------- */
  function prepararControles() {
    var opcGen = GENEROS.map(function (g) { return '<option value="' + g.clave + '">' + esc(g.corta) + "</option>"; }).join("");
    var zonas = {};
    estado.bares.forEach(function (b) { if (texto(b.zona)) zonas[b.zona.trim()] = true; });
    var opcZona = Object.keys(zonas).sort(function (a, b) {
      var ia = ZONAS_ORDEN.indexOf(a), ib = ZONAS_ORDEN.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, "es");
    }).map(function (z) { return '<option value="' + esc(z) + '">' + esc(z) + "</option>"; }).join("");
    var manana = diaSemana(sumarDias(estado.hoy, 1));
    var opcDia = '<option value="">Cualquier día</option><option value="hoy">Hoy (' + estado.diaHoy + ')</option><option value="manana">Mañana (' + manana + ')</option><option value="finde">Este fin de semana</option>' +
      ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"].map(function (d) { return '<option value="' + d + '">' + mayus(d) + "</option>"; }).join("");

    $$('select[data-filtro="genero"]').forEach(function (s) { s.insertAdjacentHTML("beforeend", opcGen); });
    $$('select[data-filtro="zona"]').forEach(function (s) { s.insertAdjacentHTML("beforeend", opcZona); });
    $$('select[data-filtro="dia"]').forEach(function (s) { s.innerHTML = opcDia; });
    $$("select[data-filtro]").forEach(function (s) {
      s.addEventListener("change", function () { filtros[s.getAttribute("data-filtro")] = s.value; aplicar(); });
    });

    $("#categorias").innerHTML = CATEGORIAS.map(function (c) {
      return '<button type="button" class="cat" data-cat="' + c.id + '" aria-pressed="false">' + ICONOS[c.icono] + "<span>" + esc(c.etiqueta) + "</span></button>";
    }).join("");
    $("#categorias").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cat]"); if (!b) return;
      var id = b.getAttribute("data-cat"), c = CATEGORIAS.filter(function (x) { return x.id === id; })[0], on = categoriaActiva(c);
      if (id.indexOf("g-") === 0) filtros.genero = on ? "" : id.slice(2);
      else if (id.indexOf("d-") === 0) filtros.dia = on ? "" : id.slice(2);
      else filtros.sinCover = !on;
      aplicar();
    });

    var t;
    $("#f-texto").addEventListener("input", function (e) { clearTimeout(t); t = setTimeout(function () { filtros.texto = e.target.value; pintarGrilla(); }, 120); });

    $("#abrir-hoja").addEventListener("click", function () { $("#hoja").showModal(); });
    $("#hoja").addEventListener("close", function () {
      if ($("#hoja").returnValue === "ver") irABares();
      $("#abrir-hoja").focus();
    });
    $$("[data-ir-bares]").forEach(function (b) { b.addEventListener("click", irABares); });
    $("#ver-favoritos").addEventListener("click", function () { filtros.soloFavs = !filtros.soloFavs; aplicar(); irABares(); });
  }
  function irABares() {
    var reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var y = $("#bares").getBoundingClientRect().top + window.scrollY - $(".barra").offsetHeight - 8;
    window.scrollTo({ top: y, behavior: reducir ? "auto" : "smooth" });
  }
  function aplicar() {
    $$("select[data-filtro]").forEach(function (s) { s.value = filtros[s.getAttribute("data-filtro")]; });
    $$("[data-cat]").forEach(function (b) {
      var c = CATEGORIAS.filter(function (x) { return x.id === b.getAttribute("data-cat"); })[0];
      b.setAttribute("aria-pressed", categoriaActiva(c) ? "true" : "false");
    });
    var res = [
      filtros.genero ? GEN[filtros.genero].corta : "Cualquier género",
      filtros.zona || "toda Bogotá",
      filtros.dia ? $('#f-dia option[value="' + filtros.dia + '"]').textContent.toLowerCase() : "cualquier día"
    ];
    $("#resumen-filtros").textContent = res.join(", ");
    pintarGrilla();
    pintarFlotante();
  }
  function limpiar() {
    filtros = { genero: "", zona: "", dia: "", sinCover: false, texto: "", soloFavs: false };
    $("#f-texto").value = "";
    aplicar();
  }
  function pasa(b) {
    if (filtros.soloFavs && !esFav(b.id)) return false;
    if (filtros.genero && generosDe(b).indexOf(filtros.genero) < 0) return false;
    if (filtros.zona && (b.zona || "").trim() !== filtros.zona) return false;
    if (filtros.sinCover && !esSinCover(b)) return false;
    var fechas = fechasDelFiltro(filtros.dia);
    if (fechas && !fechas.some(function (f) { return tieneMusicaEn(b, f); })) return false;
    var q = normalizar(filtros.texto).trim();
    if (q && normalizar((b.nombre || "") + " " + (b.barrio || "") + " " + (b.zona || "")).indexOf(q) < 0) return false;
    return true;
  }

  /* ---------- Hoy y esta semana ---------- */
  function enlaceFicha(id, contenido) {
    return '<a href="#bar-' + esc(id) + '" data-abrir="' + esc(id) + '">' + contenido + "</a>";
  }
  function esDeComunidad(e) { return typeof (e && e.fuente) === "string" && e.fuente.indexOf("senales/reportes") >= 0; }
  var ETIQUETA_COMUNIDAD = '<span class="comunidad"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5M16 5.2a3 3 0 0 1 0 5.6M18 14.4c1.6.7 2.6 2.3 3 4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Reportado por la comunidad</span>';
  function tarjetaSugerir(clase) {
    return '<li class="' + clase + '"><button type="button" class="sugerir-tarjeta" data-sugerir aria-haspopup="dialog">' +
      '<span class="sugerir-tarjeta__icono" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span>' +
      '<span class="sugerir-tarjeta__texto">¿Conoces un bar, una sala o un concierto que no está?</span>' +
      '<span class="sugerir-tarjeta__accion">Cuéntanos</span></button></li>';
  }
  function tarjetaEvento(e, conDia) {
    var b = estado.porId[e.bar_id] || null;
    var g = GEN[e.genero] ? e.genero : (generosDe(b)[0] || "");
    var h = hora(e.hora);
    var dif = diferencia(estado.hoy, e.fecha);
    var diaCorto = dif === 0 ? "Hoy" : dif === 1 ? "Mañana" : mayus(diaSemana(e.fecha)) + " " + new Date(aUTC(e.fecha)).getUTCDate();
    var cuando = conDia ? diaCorto + (h ? ", " + h : "") : (h || "Hora por confirmar");
    var pr = precio(e.precio);
    var titulo = esc(texto(e.titulo) || "Evento");
    return '<li><article class="evento">' +
      '<div class="evento__portada">' + arte(g, e.id || e.titulo) + '<span class="evento__fecha">' + esc(cuando) + "</span></div>" +
      '<div class="evento__textos"><h3 class="evento__titulo">' + (b ? enlaceFicha(b.id, titulo) : titulo) + "</h3>" +
      (b ? '<p class="evento__linea"><strong>' + esc(b.nombre || "Bar") + "</strong>" + (texto(b.barrio) ? " · " + esc(b.barrio) : "") + "</p>" : "") +
      (texto(e.artista) ? '<p class="evento__linea">' + esc(e.artista) + "</p>" : "") +
      '<p class="evento__linea">' + [g ? GEN[g].corta : null, pr].filter(Boolean).map(esc).join(" · ") + "</p>" +
      (esDeComunidad(e) ? '<p class="evento__linea">' + ETIQUETA_COMUNIDAD + "</p>" : "") +
      "</div></article></li>";
  }
  function tarjetaFijaHoy(b) {
    var g = generosDe(b)[0] || "";
    var desc = fijaEl(b, estado.diaHoy).map(function (p) { return p.descripcion || "Abre"; }).join(" / ");
    return '<li><article class="evento">' +
      '<div class="evento__portada">' + arte(g, b.id) + '<span class="evento__fecha">Todos los ' + esc(plural(estado.diaHoy)) + "</span></div>" +
      '<div class="evento__textos"><h3 class="evento__titulo">' + enlaceFicha(b.id, esc(b.nombre || "Bar")) + "</h3>" +
      '<p class="evento__linea"><strong>' + esc(desc) + "</strong></p>" +
      '<p class="evento__linea">' + [texto(b.barrio), texto(b.cover)].filter(Boolean).map(esc).join(" · ") + "</p>" +
      "</div></article></li>";
  }
  function plural(d) { return d === "sábado" || d === "domingo" ? d + "s" : d; }
  function pista(id, items) {
    return '<ul class="pista" id="' + id + '" tabindex="-1">' + items.join("") + "</ul>";
  }
  function pintarHoy() {
    var cont = $("#hoy-contenido"), html = "";
    if (estado.errorBares && estado.errorEventos) {
      cont.innerHTML = '<div class="vacio vacio--error"><p><strong>No se pudo cargar la guía.</strong></p><p>Revisa tu conexión y vuelve a cargar la página.</p></div>';
      return;
    }
    if (estado.errorEventos) html += '<div class="vacio vacio--error"><p><strong>La programación de eventos no cargó.</strong></p><p>Te mostramos los bares con programación fija. Vuelve a cargar la página para intentarlo de nuevo.</p></div>';
    var deHoy = estado.eventos.filter(function (e) { return e.fecha === estado.hoy; });
    if (deHoy.length) { cont.innerHTML = html + pista("hoy-pista", deHoy.map(function (e) { return tarjetaEvento(e, false); })); return flechas("hoy-pista"); }
    var abren = estado.bares.filter(function (b) { return fijaEl(b, estado.diaHoy).length; });
    if (abren.length) {
      html += '<p class="nota" style="margin-bottom:1rem">' + (estado.errorEventos ? "" : "No hay eventos especiales registrados para hoy. ") + "Estos bares tienen programación fija los " + esc(plural(estado.diaHoy)) + ".</p>";
      cont.innerHTML = html + pista("hoy-pista", abren.map(tarjetaFijaHoy));
      return flechas("hoy-pista");
    }
    var prox = estado.eventos[0], msj = '<div class="vacio"><p><strong>Hoy no hay eventos ni bares con programación fija registrada.</strong></p>';
    if (prox) {
      var b = estado.porId[prox.bar_id];
      msj += "<p>Lo más próximo: <strong>" + esc(prox.titulo || "Evento") + "</strong>" + (b ? " en " + enlaceFicha(b.id, esc(b.nombre)) : "") + ", " + esc(fechaRelativa(prox.fecha)) + (hora(prox.hora) ? " a las " + esc(hora(prox.hora)) : ".") + "</p>";
    } else {
      for (var i = 1; i <= 7; i++) {
        var d = diaSemana(sumarDias(estado.hoy, i)), bs = estado.bares.filter(function (x) { return fijaEl(x, d).length; });
        if (bs.length) { msj += "<p>El próximo día con música es el <strong>" + esc(d) + "</strong>: " + bs.slice(0, 3).map(function (x) { return enlaceFicha(x.id, esc(x.nombre)); }).join(", ") + (bs.length > 3 ? " y otros." : "."); break; }
      }
    }
    cont.innerHTML = html + msj + "</div>";
    flechas(null, "hoy-pista");
  }
  function pintarSemana() {
    var cont = $("#semana-contenido");
    if (estado.errorEventos) { cont.innerHTML = '<p class="nota">La programación no está disponible en este momento.</p>'; return; }
    var fin = sumarDias(estado.hoy, 6);
    var evs = estado.eventos.filter(function (e) { return e.fecha <= fin; });
    if (!evs.length) {
      var prox = estado.eventos[0];
      cont.innerHTML = '<div class="vacio"><p>No hay eventos con fecha confirmada en los próximos siete días.</p>' +
        (prox ? "<p>El siguiente es <strong>" + esc(prox.titulo || "un evento") + "</strong>" + (estado.porId[prox.bar_id] ? " en " + enlaceFicha(prox.bar_id, esc(estado.porId[prox.bar_id].nombre)) : "") + ", el " + esc(fechaLarga(prox.fecha)) + ".</p>" : "") +
        "<p>Mientras tanto, revisa la programación fija de cada bar.</p>" +
        '<p>¿Sabes de un concierto que no está? <button type="button" class="enlace" data-sugerir aria-haspopup="dialog">Cuéntanos</button>.</p></div>';
      return;
    }
    cont.innerHTML = pista("semana-pista", evs.map(function (e) { return tarjetaEvento(e, true); }).concat(tarjetaSugerir("pista__sugerir")));
    flechas("semana-pista");
  }
  /* Flechas de desplazamiento para las filas (escritorio) */
  function flechas(idPista, limpiarId) {
    var caja = $('[data-flechas="' + (idPista || limpiarId) + '"]');
    if (!caja) return;
    if (!idPista) { caja.innerHTML = ""; return; }
    var p = document.getElementById(idPista);
    caja.innerHTML = '<button type="button" class="redondo" data-dir="-1" aria-label="Anteriores" aria-controls="' + idPista + '"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" class="redondo" data-dir="1" aria-label="Siguientes" aria-controls="' + idPista + '"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    var actualizar = function () {
      caja.querySelector('[data-dir="-1"]').disabled = p.scrollLeft < 4;
      caja.querySelector('[data-dir="1"]').disabled = p.scrollLeft + p.clientWidth >= p.scrollWidth - 4;
    };
    caja.addEventListener("click", function (e) {
      var b = e.target.closest("[data-dir]"); if (!b) return;
      p.scrollBy({ left: +b.getAttribute("data-dir") * p.clientWidth * 0.9, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
    p.addEventListener("scroll", actualizar, { passive: true });
    window.addEventListener("resize", actualizar);
    actualizar();
  }

  /* ---------- Grilla de bares ---------- */
  function lineaProgramacion(b) {
    var evHoy = estado.eventos.filter(function (e) { return e.bar_id === b.id && e.fecha === estado.hoy; })[0];
    if (evHoy) return "<strong>Hoy:</strong> " + esc(texto(evHoy.titulo) || "evento") + (hora(evHoy.hora) ? ", " + esc(hora(evHoy.hora)) : "");
    var fh = fijaEl(b, estado.diaHoy);
    if (fh.length) return "<strong>Hoy:</strong> " + esc(fh[0].descripcion || "hay música");
    var prox = eventosDe(b.id)[0];
    if (prox) return "<strong>" + esc(mayus(fechaRelativa(prox.fecha))) + ":</strong> " + esc(texto(prox.titulo) || "evento");
    var f = fijaDe(b);
    if (f.length) {
      var orden = f.slice().sort(function (a, c) { return ((DIAS.indexOf(a.dia) - DIAS.indexOf(estado.diaHoy) + 7) % 7) - ((DIAS.indexOf(c.dia) - DIAS.indexOf(estado.diaHoy) + 7) % 7); });
      return "<strong>Los " + esc(plural(orden[0].dia)) + ":</strong> " + esc(orden[0].descripcion || "hay música");
    }
    return "Sin programación registrada";
  }
  var CORAZON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
  function tarjetaBar(b) {
    var gs = generosDe(b), hoyHay = tieneMusicaEn(b, estado.hoy);
    var donde = [texto(b.barrio), texto(b.zona) && b.zona !== b.barrio ? b.zona : null].filter(Boolean).map(esc).join(" · ");
    return '<li class="tarjeta">' +
      '<div class="tarjeta__portada">' + arte(gs[0] || "", b.id) +
      (hoyHay ? '<span class="insignia">Hoy hay música</span>' : "") +
      '<button type="button" class="corazon" data-fav="' + esc(b.id) + '" aria-pressed="false">' + CORAZON + "</button></div>" +
      '<div class="tarjeta__datos">' +
      '<h3 class="tarjeta__nombre"><a class="tarjeta__enlace" href="#bar-' + esc(b.id) + '" data-abrir="' + esc(b.id) + '">' + esc(b.nombre || "Bar sin nombre") + "</a></h3>" +
      (donde ? '<p class="tarjeta__gris">' + donde + "</p>" : "") +
      '<p class="tarjeta__prog">' + lineaProgramacion(b) + "</p>" +
      '<p class="tarjeta__cover">' + (texto(b.cover) ? "<strong>" + esc(b.cover) + "</strong>" : '<span class="tarjeta__gris">Cover sin confirmar</span>') + "</p>" +
      "</div></li>";
  }
  function pintarGrilla() {
    var ul = $("#grilla"), conteo = $("#conteo");
    if (estado.errorBares) {
      conteo.textContent = "";
      ul.innerHTML = '<li class="vacio vacio--error" style="grid-column:1/-1"><p><strong>El directorio de bares no cargó.</strong></p><p>Vuelve a cargar la página en un momento.</p></li>';
      return;
    }
    var vis = estado.bares.filter(pasa);
    var activos = filtros.genero || filtros.zona || filtros.dia || filtros.sinCover || filtros.texto.trim() || filtros.soloFavs;
    conteo.innerHTML = (filtros.soloFavs ? "Tus favoritos: " : "") + (vis.length === 1 ? "1 bar" : vis.length + " bares") +
      (activos ? '. <button type="button" class="enlace" data-limpiar>Quitar filtros</button>' : " en la guía.");
    if (!vis.length) {
      ul.innerHTML = '<li class="vacio" style="grid-column:1/-1"><p><strong>Ningún bar cumple todos los filtros.</strong></p><p>Prueba con otro día, otra zona u otro género, o <button type="button" class="enlace" data-limpiar>quita los filtros</button>.</p>' +
        '<p>¿Conoces un lugar que debería estar aquí? <button type="button" class="enlace" data-sugerir aria-haspopup="dialog">Cuéntanos</button>.</p></li>';
      return;
    }
    ul.innerHTML = vis.map(tarjetaBar).join("") + tarjetaSugerir("tarjeta tarjeta--sugerir");
    $$("#grilla [data-fav]").forEach(pintarCorazon);
  }

  /* ---------- Ficha (vista detalle) ---------- */
  var origenFoco = null;
  function contenidoFicha(b) {
    var gs = generosDe(b), fija = fijaDe(b), evs = eventosDe(b.id).slice(0, 8);
    var donde = [texto(b.barrio), texto(b.zona) && b.zona !== b.barrio ? b.zona : null].filter(Boolean).map(esc).join(" · ");
    var hoyFija = fijaEl(b, estado.diaHoy), evHoy = evs.filter(function (e) { return e.fecha === estado.hoy; });
    var hoyTxt = evHoy.length ? esc(evHoy[0].titulo || "Evento") + (hora(evHoy[0].hora) ? ", " + esc(hora(evHoy[0].hora)) : "")
      : hoyFija.length ? esc(hoyFija.map(function (p) { return p.descripcion || "Abre"; }).join(" / ")) : null;
    var mapa = urlSegura(b.mapa), ig = urlSegura(b.instagram), web = urlSegura(b.web), fb = urlSegura(b.facebook);
    var ver = texto(b.verificado);
    var otros = [];
    if (web) otros.push('<a href="' + esc(web) + '" target="_blank" rel="noopener">Sitio web<span class="sr"> (abre en otra pestaña)</span></a>');
    if (fb) otros.push('<a href="' + esc(fb) + '" target="_blank" rel="noopener">Facebook<span class="sr"> (abre en otra pestaña)</span></a>');

    return '<div class="ficha__portada">' + arte(gs[0] || "", b.id + "-ficha") + "</div>" +
      '<h2 class="ficha__titulo" id="ficha-titulo">' + esc(b.nombre || "Bar sin nombre") + "</h2>" +
      (donde ? '<p class="ficha__sitio">' + donde + "</p>" : "") +
      (gs.length ? '<div class="ficha__generos">' + gs.map(function (g) { return '<span class="genero" data-genero="' + g + '" title="' + esc(GEN[g].larga) + '">' + esc(GEN[g].corta) + "</span>"; }).join("") + "</div>" : "") +
      '<div class="ficha__columnas"><div class="ficha__principal">' +
      "<section><h3>Sobre el bar</h3><p class=\"ficha__desc\">" + (texto(b.descripcion) ? esc(b.descripcion) : "Todavía no tenemos descripción de este bar.") + "</p></section>" +
      "<section><h3>Programación fija</h3>" + (fija.length ? '<ul class="lista-fija">' + fija.map(function (p) {
        var h = p.dia === estado.diaHoy;
        return '<li class="' + (h ? "es-hoy" : "") + '"><span class="d">' + esc(p.dia) + (h ? " (hoy)" : "") + "</span><span>" + esc(p.descripcion || "Abre") + "</span></li>";
      }).join("") + "</ul>" : '<p class="nota">Sin programación fija registrada.</p>') + "</section>" +
      "<section><h3>Próximos eventos</h3>" + (evs.length ? '<ul class="lista-eventos">' + evs.map(function (e) {
        var d = new Date(aUTC(e.fecha)), pr = precio(e.precio);
        return '<li><span class="calendario" aria-hidden="true">' + MESES_CORTOS[d.getUTCMonth()] + "<b>" + d.getUTCDate() + "</b></span><span>" +
          '<span class="t">' + esc(texto(e.titulo) || "Evento") + (texto(e.artista) ? ", " + esc(e.artista) : "") + "</span>" +
          '<span class="m">' + esc(etiquetaFecha(e.fecha)) +
          (hora(e.hora) ? ", " + esc(hora(e.hora)) : "") + (pr ? " · " + esc(pr) : "") + "</span>" +
          (esDeComunidad(e) ? ETIQUETA_COMUNIDAD : "") + "</span></li>";
      }).join("") + "</ul>" : '<p class="nota">No hay eventos con fecha confirmada por ahora.</p>') + "</section>" +
      "</div>" +
      '<aside class="ficha__lateral" aria-label="Datos prácticos">' +
      (hoyTxt ? '<p class="hoy-linea"><strong>Hoy:</strong> ' + hoyTxt + "</p>" : "") +
      "<dl>" +
      "<div><dt>Horario</dt><dd>" + (texto(b.horario) ? esc(b.horario) : "Sin dato; confirma con el bar") + "</dd></div>" +
      "<div><dt>Cover</dt><dd>" + (texto(b.cover) ? esc(b.cover) : "Sin confirmar") + "</dd></div>" +
      "<div><dt>Dirección</dt><dd>" + (texto(b.direccion) ? esc(b.direccion) + (texto(b.barrio) ? ", " + esc(b.barrio) : "") : "Sin dato") + "</dd></div>" +
      "</dl>" +
      ((mapa || ig) ? '<div class="ficha__botones">' +
        (mapa ? '<a class="boton boton--acento" href="' + esc(mapa) + '" target="_blank" rel="noopener">Cómo llegar<span class="sr"> (abre el mapa en otra pestaña)</span></a>' : "") +
        (ig ? '<a class="boton boton--borde" href="' + esc(ig) + '" target="_blank" rel="noopener">Instagram<span class="sr"> (abre en otra pestaña)</span></a>' : "") +
        "</div>" : "") +
      (otros.length ? '<div class="ficha__otros">' + otros.join("") + "</div>" : "") +
      '<p class="verificado">' + (ver && !isNaN(aUTC(ver)) ? "Verificado el " + esc(fechaLarga(ver, true)) + "." : "Sin fecha de verificación.") + "</p>" +
      "</aside></div>";
  }
  function abrirFicha(id, empujar) {
    var b = estado.porId[id], dlg = $("#ficha");
    if (!b) return false;
    if (empujar) history.pushState({ ficha: id }, "", "#bar-" + encodeURIComponent(id));
    $("#ficha-cuerpo").innerHTML = contenidoFicha(b);
    $("#ficha-guardar").setAttribute("data-id", id);
    pintarCorazonFicha(id);
    document.title = (b.nombre || "Bar") + " | Rumba Bogotá";
    if (!dlg.open) { if (!origenFoco) origenFoco = document.activeElement; dlg.showModal(); document.body.classList.add("sin-scroll"); }
    dlg.scrollTop = 0;
    $("#ficha-cerrar").focus();
    return true;
  }
  function cerrarDialogo() {
    var dlg = $("#ficha");
    if (dlg.open) dlg.close();
    document.body.classList.remove("sin-scroll");
    document.title = "Rumba Bogotá: bares de salsa y folclor colombiano";
    if (origenFoco && document.contains(origenFoco)) origenFoco.focus();
    origenFoco = null;
  }
  function pedirCierre() {
    if (history.state && history.state.ficha) history.back(); // popstate cierra
    else { history.replaceState(null, "", location.pathname + location.search); cerrarDialogo(); }
  }
  function abrirDesdeHash() {
    var m = /^#bar-(.+)$/.exec(location.hash);
    if (m && abrirFicha(decodeURIComponent(m[1]), false)) return;
    if (m && !estado.porId[decodeURIComponent(m[1])]) avisar("No encontramos ese bar en la guía.");
    cerrarDialogo();
  }

  /* ---------- Sugerencias ("¿Falta algo?") ---------- */
  var origenSugerir = null;
  function campo(id) { return document.getElementById(id); }
  function tipoSugerencia() { var r = $('#sugerir-form input[name="tipo"]:checked'); return r ? r.value : "lugar"; }
  function ajustarTipo() {
    var ev = tipoSugerencia() === "evento";
    campo("s-cuando").hidden = !ev;
    campo("s-nombre-etiqueta").textContent = ev ? "Nombre del evento o artista" : "Nombre del lugar";
    campo("s-nombre").placeholder = ev ? "Ej.: Concierto de Grupo Bahía" : "Ej.: Salsa al Parque Bar";
    campo("s-lugar-etiqueta").textContent = ev ? "Lugar o barrio" : "Barrio o dirección";
    campo("s-lugar").placeholder = ev ? "Bar o sala, y barrio" : "Ej.: Chapinero, Cra. 7 con 60";
    if (!ev) marcarError("s-fecha", "");
  }
  function marcarError(id, msg) {
    var c = campo(id), e = campo(id + "-error");
    if (msg) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid");
    if (e) e.textContent = msg;
  }
  function normalizarEnlace(v) {
    v = v.trim(); if (!v) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v;
    return urlSegura(v);
  }
  function validarSugerencia() {
    var errores = [], ev = tipoSugerencia() === "evento";
    var nombre = campo("s-nombre").value.trim();
    marcarError("s-nombre", nombre ? "" : "Escribe el nombre " + (ev ? "del evento o del artista." : "del lugar."));
    if (!nombre) errores.push("s-nombre");
    var f = campo("s-fecha").value;
    if (ev && !/^\d{4}-\d{2}-\d{2}$/.test(f)) { marcarError("s-fecha", "Indica la fecha del evento."); errores.push("s-fecha"); }
    else if (ev && f < estado.hoy) { marcarError("s-fecha", "La fecha ya pasó; revisa el día del evento."); errores.push("s-fecha"); }
    else marcarError("s-fecha", "");
    var enl = campo("s-enlace").value.trim();
    if (enl && !normalizarEnlace(enl)) { marcarError("s-enlace", "El enlace no parece válido. Cópialo completo, por ejemplo https://instagram.com/…"); errores.push("s-enlace"); }
    else marcarError("s-enlace", "");
    if (errores.length) campo(errores[0]).focus();
    return !errores.length;
  }
  function datosSugerencia() {
    var ev = tipoSugerencia() === "evento";
    var gens = $$('#sugerir-form input[name="genero"]:checked').map(function (c) { return GEN[c.value].corta; });
    var nombre = campo("s-nombre").value.trim(), f = campo("s-fecha").value, h = campo("s-hora").value;
    var lineas = [
      "Tipo: " + (ev ? "Evento" : "Lugar"),
      "Nombre: " + nombre,
      "Género: " + (gens.length ? gens.join(", ") : "Sin indicar")
    ];
    if (ev) {
      lineas.push("Fecha: " + f + " (" + fechaLarga(f, true) + ")");
      lineas.push("Hora: " + (h ? h + " (" + hora(h) + ")" : "Sin indicar"));
    }
    lineas.push("Lugar o barrio: " + (campo("s-lugar").value.trim() || "Sin indicar"));
    lineas.push("Enlace: " + (normalizarEnlace(campo("s-enlace").value) || "Sin indicar"));
    lineas.push("Comentario: " + (campo("s-comentario").value.trim().replace(/\s*\n\s*/g, " / ") || "Sin comentario"));
    var titulo = (ev ? "Evento: " : "Lugar: ") + nombre + (ev && f ? " (" + new Date(aUTC(f)).getUTCDate() + " de " + MESES[new Date(aUTC(f)).getUTCMonth()] + ")" : "");
    return { titulo: titulo, cuerpo: lineas.join("\n") + "\n\n_Enviado desde el formulario «¿Falta algo?» de Rumba Bogotá._" };
  }
  function abrirExterno(url, etiqueta) {
    var w = window.open(url, "_blank");
    if (w) { try { w.opener = null; } catch (e) { /* sin acceso */ } return true; }
    var r = campo("sugerir-respaldo");
    r.innerHTML = "Tu navegador bloqueó la pestaña nueva. <a href=\"" + esc(url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(etiqueta) + "</a>.";
    r.hidden = false;
    return false;
  }
  function terminarEnvio(ok, destino) {
    if (!ok) return;
    cerrarSugerir();
    campo("sugerir-form").reset(); ajustarTipo();
    avisar("Abrimos " + destino + " en otra pestaña. ¡Gracias por contarnos!");
  }
  function enviarGithub(e) {
    e.preventDefault();
    if (!validarSugerencia()) return;
    var d = datosSugerencia();
    var url = REPO_ISSUES + "?labels=sugerencia&title=" + encodeURIComponent(d.titulo) + "&body=" + encodeURIComponent(d.cuerpo);
    terminarEnvio(abrirExterno(url, "Abre GitHub aquí para enviar tu sugerencia"), "GitHub");
  }
  function enviarAlterno() {
    if (!CONTACTO_ALTERNATIVO || !validarSugerencia()) return;
    var d = datosSugerencia(), c = CONTACTO_ALTERNATIVO, url;
    if (c.tipo === "email") {
      url = "mailto:" + encodeURIComponent(String(c.valor)).replace(/%40/g, "@") + "?subject=" + encodeURIComponent("Rumba Bogotá: " + d.titulo) + "&body=" + encodeURIComponent(d.cuerpo);
      location.href = url;
      terminarEnvio(true, "tu correo");
    } else {
      url = "https://wa.me/" + String(c.valor).replace(/\D/g, "") + "?text=" + encodeURIComponent(d.titulo + "\n\n" + d.cuerpo);
      terminarEnvio(abrirExterno(url, "Abre WhatsApp aquí para enviar tu sugerencia"), "WhatsApp");
    }
  }
  function abrirSugerir(disparador) {
    var dlg = campo("sugerir");
    if (dlg.open) return;
    origenSugerir = disparador || document.activeElement;
    campo("s-fecha").min = estado.hoy || "";
    campo("sugerir-respaldo").hidden = true;
    ajustarTipo();
    dlg.showModal();
    document.body.classList.add("sin-scroll");
    dlg.scrollTop = 0;
    campo("sugerir-cerrar").focus();
  }
  function cerrarSugerir() { var dlg = campo("sugerir"); if (dlg.open) dlg.close(); }
  (function prepararSugerir() {
    var dlg = campo("sugerir"), alt = campo("sugerir-alterno");
    if (CONTACTO_ALTERNATIVO && texto(String(CONTACTO_ALTERNATIVO.valor || "")) && (CONTACTO_ALTERNATIVO.tipo === "email" || CONTACTO_ALTERNATIVO.tipo === "whatsapp")) {
      alt.textContent = CONTACTO_ALTERNATIVO.tipo === "email" ? "Enviar por correo" : "Enviar por WhatsApp";
      alt.hidden = false;
      alt.addEventListener("click", enviarAlterno);
      campo("sugerir-form").querySelector(".sugerir__nota").textContent = "El botón principal abre GitHub (necesitas una cuenta gratuita). Si no tienes cuenta, usa la otra opción.";
    }
    $$('#sugerir-form input[name="tipo"]').forEach(function (r) { r.addEventListener("change", ajustarTipo); });
    campo("sugerir-form").addEventListener("submit", enviarGithub);
    campo("s-nombre").addEventListener("input", function () { if (this.value.trim()) marcarError("s-nombre", ""); });
    campo("sugerir-cerrar").addEventListener("click", cerrarSugerir);
    dlg.addEventListener("click", function (e) { if (e.target === dlg) cerrarSugerir(); });
    dlg.addEventListener("close", function () {
      if (!$("#ficha").open) document.body.classList.remove("sin-scroll");
      if (origenSugerir && document.contains(origenSugerir)) origenSugerir.focus();
      origenSugerir = null;
    });
  })();

  /* ---------- Pie ---------- */
  function pintarPie() {
    var f = estado.actualizado && fechaHoraActualizado(estado.actualizado);
    $("#pie-actualizado").textContent = f ? "Programación actualizada el " + f + (/\.$/.test(f) ? "" : ".") : "Programación actualizada: sin dato.";
  }

  /* ---------- Eventos globales ---------- */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-abrir]");
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      origenFoco = a;
      abrirFicha(a.getAttribute("data-abrir"), true);
      return;
    }
    var s = e.target.closest("[data-sugerir]");
    if (s) { e.preventDefault(); abrirSugerir(s); return; }
    var f = e.target.closest("[data-fav]");
    if (f) { e.preventDefault(); alternarFav(f.getAttribute("data-fav")); return; }
    if (e.target.closest("[data-limpiar]")) {
      limpiar();
      if ($("#hoja").open) $("#hoja").close();
    }
  });
  $("#ficha-cerrar").addEventListener("click", pedirCierre);
  $("#ficha").addEventListener("cancel", function (e) { e.preventDefault(); pedirCierre(); });
  $("#ficha").addEventListener("click", function (e) { if (e.target === e.currentTarget) pedirCierre(); }); // clic en el fondo
  $("#ficha-guardar").addEventListener("click", function () { alternarFav(this.getAttribute("data-id")); });
  $("#ficha-compartir").addEventListener("click", function () {
    var url = location.href, b = estado.porId[$("#ficha-guardar").getAttribute("data-id")];
    if (navigator.share) { navigator.share({ title: (b && b.nombre) || "Rumba Bogotá", url: url }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { avisar("Copiamos el enlace de la ficha."); }, function () { avisar("Copia el enlace de la barra de direcciones."); });
    else avisar("Copia el enlace de la barra de direcciones.");
  });
  window.addEventListener("popstate", abrirDesdeHash);
  window.addEventListener("hashchange", function () { if (!$("#ficha").open || !/^#bar-/.test(location.hash)) abrirDesdeHash(); });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();

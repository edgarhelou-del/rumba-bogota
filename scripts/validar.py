#!/usr/bin/env python3
"""Valida (y opcionalmente arregla) los datos de Rumba Bogotá.

Uso:
    python3 scripts/validar.py [--arreglar] [--hoy AAAA-MM-DD] [--dir data/]

Revisa data/bares.json y data/eventos.json contra data/ESQUEMA.md.
Código de salida: 0 si no hay errores, 1 si quedan errores.
Solo usa la biblioteca estándar de Python 3.
"""

import argparse
import json
import os
import re
import sys
import tempfile
import unicodedata
from datetime import date, datetime, timedelta, timezone

# Colombia no tiene horario de verano: America/Bogota es siempre UTC-5.
BOGOTA = timezone(timedelta(hours=-5), "America/Bogota")

GENEROS = {
    "salsa": "Salsa",
    "currulao": "Currulao y Pacífico",
    "andina": "Andina colombiana",
    "cumbia": "Cumbia",
    "caribe": "Folclor caribe",
}
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
# Variantes que --arreglar convierte a la forma canónica.
DIAS_ALIAS = {"miercoles": "miércoles", "sabado": "sábado"}
TIPOS = {"bar", "escenario"}
ZONAS = {"Chapinero", "Centro", "Teusaquillo", "Usaquén", "Norte", "Sur", "Occidente"}
DIAS_ADELANTE = 30

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
FECHA_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
HORA_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")

CAMPOS_BAR = {
    # campo: (tipo, obligatorio_no_nulo)
    "id": (str, True),
    "nombre": (str, True),
    "tipo": (str, True),
    "generos": (list, True),
    "descripcion": (str, True),
    "barrio": (str, False),
    "zona": (str, True),
    "direccion": (str, False),
    "horario": (str, False),
    "programacion_fija": (list, True),
    "cover": (str, False),
    "instagram": (str, False),
    "web": (str, False),
    "facebook": (str, False),
    "mapa": (str, True),
    "fuentes": (list, True),
    "verificado": (str, True),
}
CAMPOS_EVENTO = {
    "id": (str, True),
    "bar_id": (str, True),
    "fecha": (str, True),
    "hora": (str, False),
    "titulo": (str, True),
    "artista": (str, False),
    "genero": (str, True),
    "precio": (str, False),
    "fuente": (str, True),
}
CAMPOS_URL_BAR = ("instagram", "web", "facebook", "mapa")


class Reporte:
    def __init__(self):
        self.errores = []
        self.avisos = []
        self.arreglos = []

    def error(self, msg):
        self.errores.append(msg)

    def aviso(self, msg):
        self.avisos.append(msg)

    def arreglo(self, msg):
        self.arreglos.append(msg)


# ---------------------------------------------------------------- utilidades

def sin_tildes(texto):
    nfkd = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in nfkd if not unicodedata.combining(c))


def normalizar_titulo(texto):
    t = sin_tildes(str(texto)).casefold()
    t = re.sub(r"[^a-z0-9]+", " ", t)
    return " ".join(t.split())


def fecha_valida(valor):
    if not isinstance(valor, str) or not FECHA_RE.match(valor):
        return None
    try:
        return date.fromisoformat(valor)
    except ValueError:
        return None


def fecha_hora_valida(valor):
    if not isinstance(valor, str):
        return None
    try:
        dt = datetime.fromisoformat(valor)
    except ValueError:
        return None
    return dt if dt.tzinfo is not None else None


def es_url(valor):
    return isinstance(valor, str) and valor.startswith("https://") and len(valor) > len("https://") and " " not in valor


def nombre_tipo(t):
    return {str: "texto", list: "lista", dict: "objeto"}.get(t, t.__name__)


def cargar_json(ruta, rep):
    if not os.path.exists(ruta):
        rep.error(f"No existe el archivo {ruta}")
        return None
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as e:
        rep.error(f"{ruta}: JSON inválido (línea {e.lineno}, columna {e.colno}): {e.msg}")
    except UnicodeDecodeError:
        rep.error(f"{ruta}: el archivo no está en UTF-8")
    return None


def guardar_json(ruta, datos):
    carpeta = os.path.dirname(os.path.abspath(ruta))
    fd, tmp = tempfile.mkstemp(dir=carpeta, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(datos, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, ruta)


def revisar_campos(obj, campos, donde, rep):
    for campo, (tipo, obligatorio) in campos.items():
        if campo not in obj:
            rep.error(f"{donde}: falta el campo obligatorio «{campo}»")
            continue
        valor = obj[campo]
        if valor is None:
            if obligatorio:
                rep.error(f"{donde}: «{campo}» no puede ser null")
            continue
        if not isinstance(valor, tipo):
            rep.error(f"{donde}: «{campo}» debe ser {nombre_tipo(tipo)}{'' if obligatorio else ' o null'}")
            continue
        if tipo is str and not valor.strip():
            rep.error(f"{donde}: «{campo}» está vacío (usar null si no se sabe)")
    for campo in obj:
        if campo not in campos:
            rep.aviso(f"{donde}: campo no previsto en el esquema «{campo}»")


# ------------------------------------------------------------------- arreglos

def arreglar_bares(bares, rep):
    for bar in bares:
        if not isinstance(bar, dict):
            continue
        for item in bar.get("programacion_fija") or []:
            if isinstance(item, dict) and isinstance(item.get("dia"), str):
                original = item["dia"]
                nuevo = original.strip().lower()
                nuevo = DIAS_ALIAS.get(nuevo, nuevo)
                if nuevo != original:
                    item["dia"] = nuevo
                    rep.arreglo(f"Bar «{bar.get('id')}»: día «{original}» → «{nuevo}»")
    antes = [b.get("id") if isinstance(b, dict) else None for b in bares]
    bares.sort(key=lambda b: normalizar_titulo(b.get("nombre", "")) if isinstance(b, dict) else "")
    if antes != [b.get("id") if isinstance(b, dict) else None for b in bares]:
        rep.arreglo("Bares ordenados por nombre")


def clave_duplicado(ev):
    return (ev.get("bar_id"), ev.get("fecha"), normalizar_titulo(ev.get("titulo", "")))


def arreglar_eventos(datos, hoy, rep):
    eventos = datos.get("eventos")
    if not isinstance(eventos, list):
        return
    limite = hoy + timedelta(days=DIAS_ADELANTE)
    conservados, vistos = [], {}
    pasados = lejanos = duplicados = 0

    def completitud(ev):
        return sum(1 for v in ev.values() if v is not None)

    for ev in eventos:
        if not isinstance(ev, dict):
            conservados.append(ev)
            continue
        f = fecha_valida(ev.get("fecha"))
        if f is not None and f < hoy:
            pasados += 1
            continue
        if f is not None and f > limite:
            lejanos += 1
            continue
        clave = clave_duplicado(ev)
        if f is not None and clave in vistos:
            duplicados += 1
            # Se queda el duplicado con más datos (menos campos en null).
            pos = vistos[clave]
            if completitud(ev) > completitud(conservados[pos]):
                conservados[pos] = ev
            continue
        if f is not None:
            vistos[clave] = len(conservados)
        conservados.append(ev)
    if pasados:
        rep.arreglo(f"Eventos pasados eliminados: {pasados}")
    if lejanos:
        rep.arreglo(f"Eventos a más de {DIAS_ADELANTE} días eliminados: {lejanos}")
    if duplicados:
        rep.arreglo(f"Eventos duplicados eliminados: {duplicados}")

    def orden(ev):
        if not isinstance(ev, dict):
            return ("9999-99-99", "99:99", "")
        hora = ev.get("hora") if isinstance(ev.get("hora"), str) else "99:99"
        return (str(ev.get("fecha") or "9999-99-99"), hora, normalizar_titulo(ev.get("titulo", "")))

    antes = [id(e) for e in conservados]
    conservados.sort(key=orden)
    if antes != [id(e) for e in conservados]:
        rep.arreglo("Eventos ordenados por fecha y hora")
    datos["eventos"] = conservados


# ---------------------------------------------------------------- validación

def validar_bares(bares, rep):
    ids = set()
    if not isinstance(bares, list):
        rep.error("bares.json: debe ser un arreglo (lista) de bares")
        return ids
    if not bares:
        rep.aviso("bares.json: no hay bares")
    for i, bar in enumerate(bares):
        donde = f"bares.json[{i}]"
        if not isinstance(bar, dict):
            rep.error(f"{donde}: cada bar debe ser un objeto")
            continue
        if isinstance(bar.get("id"), str):
            donde = f"Bar «{bar['id']}»"
        revisar_campos(bar, CAMPOS_BAR, donde, rep)

        bid = bar.get("id")
        if isinstance(bid, str):
            if not SLUG_RE.match(bid):
                rep.error(f"{donde}: id inválido (solo minúsculas, números y guiones)")
            if bid in ids:
                rep.error(f"{donde}: id repetido")
            ids.add(bid)

        generos = bar.get("generos")
        if isinstance(generos, list):
            if not generos:
                rep.error(f"{donde}: «generos» no puede estar vacío")
            for g in generos:
                if g not in GENEROS:
                    rep.error(f"{donde}: género no permitido «{g}» (válidos: {', '.join(GENEROS)})")
            if len(set(map(str, generos))) != len(generos):
                rep.aviso(f"{donde}: géneros repetidos")

        if bar.get("tipo") is not None and bar.get("tipo") not in TIPOS:
            rep.error(f"{donde}: tipo no permitido «{bar.get('tipo')}» (válidos: bar, escenario)")
        zona = bar.get("zona")
        if isinstance(zona, str) and zona not in ZONAS:
            rep.error(f"{donde}: zona no permitida «{zona}» (válidas: {', '.join(sorted(ZONAS))})")

        prog = bar.get("programacion_fija")
        if isinstance(prog, list):
            for j, item in enumerate(prog):
                d2 = f"{donde}, programacion_fija[{j}]"
                if not isinstance(item, dict):
                    rep.error(f"{d2}: debe ser un objeto con «dia» y «descripcion»")
                    continue
                dia = item.get("dia")
                if dia not in DIAS:
                    rep.error(f"{d2}: día inválido «{dia}» (válidos: {', '.join(DIAS)})")
                if not isinstance(item.get("descripcion"), str) or not item["descripcion"].strip():
                    rep.error(f"{d2}: falta «descripcion» (texto)")

        for campo in CAMPOS_URL_BAR:
            valor = bar.get(campo)
            if isinstance(valor, str) and not es_url(valor):
                rep.error(f"{donde}: «{campo}» debe ser una URL que empiece por https://")

        fuentes = bar.get("fuentes")
        if isinstance(fuentes, list):
            if not fuentes:
                rep.error(f"{donde}: «fuentes» debe tener al menos una URL")
            for u in fuentes:
                if not es_url(u):
                    rep.error(f"{donde}: fuente inválida «{u}» (debe empezar por https://)")

        verif = bar.get("verificado")
        if isinstance(verif, str) and fecha_valida(verif) is None:
            rep.error(f"{donde}: «verificado» debe ser una fecha AAAA-MM-DD válida")
    return ids


def validar_eventos(datos, ids_bares, hoy, rep):
    if not isinstance(datos, dict):
        rep.error("eventos.json: debe ser un objeto con «actualizado» y «eventos»")
        return
    if "actualizado" not in datos:
        rep.error("eventos.json: falta «actualizado»")
    elif fecha_hora_valida(datos["actualizado"]) is None:
        rep.error("eventos.json: «actualizado» debe ser fecha y hora ISO con zona, p. ej. 2026-12-07T10:00:00-05:00")
    eventos = datos.get("eventos")
    if not isinstance(eventos, list):
        rep.error("eventos.json: «eventos» debe ser una lista")
        return
    for campo in datos:
        if campo not in ("actualizado", "eventos"):
            rep.aviso(f"eventos.json: campo no previsto «{campo}»")

    limite = hoy + timedelta(days=DIAS_ADELANTE)
    ids, claves = set(), {}
    for i, ev in enumerate(eventos):
        donde = f"eventos.json[{i}]"
        if not isinstance(ev, dict):
            rep.error(f"{donde}: cada evento debe ser un objeto")
            continue
        if isinstance(ev.get("id"), str):
            donde = f"Evento «{ev['id']}»"
        revisar_campos(ev, CAMPOS_EVENTO, donde, rep)

        eid = ev.get("id")
        if isinstance(eid, str):
            if not SLUG_RE.match(eid):
                rep.error(f"{donde}: id inválido (solo minúsculas, números y guiones)")
            if eid in ids:
                rep.error(f"{donde}: id repetido")
            ids.add(eid)

        bar_id = ev.get("bar_id")
        if isinstance(bar_id, str) and ids_bares is not None and bar_id not in ids_bares:
            rep.error(f"{donde}: bar_id «{bar_id}» no existe en bares.json")

        f = None
        if isinstance(ev.get("fecha"), str):
            f = fecha_valida(ev["fecha"])
            if f is None:
                rep.error(f"{donde}: «fecha» debe ser AAAA-MM-DD válida")
            elif f < hoy:
                rep.aviso(f"{donde}: evento pasado ({f}); se borra con --arreglar")
            elif f > limite:
                rep.aviso(f"{donde}: evento a más de {DIAS_ADELANTE} días ({f}); se borra con --arreglar")

        hora = ev.get("hora")
        if isinstance(hora, str) and not HORA_RE.match(hora):
            rep.error(f"{donde}: «hora» debe ser HH:MM en 24 h o null")

        genero = ev.get("genero")
        if isinstance(genero, str) and genero not in GENEROS:
            rep.error(f"{donde}: género no permitido «{genero}» (válidos: {', '.join(GENEROS)})")

        fuente = ev.get("fuente")
        if isinstance(fuente, str) and not es_url(fuente):
            rep.error(f"{donde}: «fuente» debe ser una URL que empiece por https://")

        if f is not None and isinstance(ev.get("titulo"), str):
            clave = clave_duplicado(ev)
            if clave in claves:
                rep.error(f"{donde}: duplicado de «{claves[clave]}» (mismo bar, fecha y título); se borra con --arreglar")
            else:
                claves[clave] = eid if isinstance(eid, str) else donde


# ------------------------------------------------------------------- resumen

def imprimir_resumen(bares, eventos_datos, hoy):
    print("\nResumen")
    print("-------")
    if isinstance(bares, list):
        validos = [b for b in bares if isinstance(b, dict)]
        print(f"Bares: {len(validos)}")
        for clave, etiqueta in GENEROS.items():
            n = sum(1 for b in validos if isinstance(b.get("generos"), list) and clave in b["generos"])
            print(f"  {etiqueta} ({clave}): {n}")
    eventos = eventos_datos.get("eventos") if isinstance(eventos_datos, dict) else None
    if isinstance(eventos, list):
        fechas = [fecha_valida(e.get("fecha")) for e in eventos if isinstance(e, dict)]
        fin_semana = hoy + timedelta(days=6)
        n_hoy = sum(1 for f in fechas if f == hoy)
        n_7 = sum(1 for f in fechas if f is not None and hoy <= f <= fin_semana)
        print(f"Eventos hoy ({hoy.isoformat()}): {n_hoy}")
        print(f"Eventos en los próximos 7 días (hoy a {fin_semana.isoformat()}): {n_7}")
        print(f"Eventos en total: {len(eventos)}")
        if isinstance(eventos_datos.get("actualizado"), str):
            print(f"Actualizado: {eventos_datos['actualizado']}")


# ---------------------------------------------------------------------- main

def main(argv=None):
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    p = argparse.ArgumentParser(description="Valida bares.json y eventos.json de Rumba Bogotá.")
    p.add_argument("--arreglar", action="store_true",
                   help="borra eventos pasados, lejanos y duplicados; ordena; normaliza días y reescribe los archivos")
    p.add_argument("--hoy", metavar="AAAA-MM-DD",
                   help="fecha de referencia (por defecto, hoy en America/Bogota)")
    p.add_argument("--dir", default=os.path.join(raiz, "data"),
                   help="carpeta con bares.json y eventos.json (por defecto, data/ del repositorio)")
    args = p.parse_args(argv)

    if args.hoy:
        hoy = fecha_valida(args.hoy)
        if hoy is None:
            print(f"Fecha inválida en --hoy: {args.hoy} (formato AAAA-MM-DD)", file=sys.stderr)
            return 2
    else:
        hoy = datetime.now(BOGOTA).date()

    ruta_bares = os.path.join(args.dir, "bares.json")
    ruta_eventos = os.path.join(args.dir, "eventos.json")
    rep = Reporte()
    bares = cargar_json(ruta_bares, rep)
    eventos = cargar_json(ruta_eventos, rep)

    if args.arreglar:
        if isinstance(bares, list):
            arreglar_bares(bares, rep)
            guardar_json(ruta_bares, bares)
        if isinstance(eventos, dict):
            arreglar_eventos(eventos, hoy, rep)
            guardar_json(ruta_eventos, eventos)

    ids_bares = validar_bares(bares, rep) if bares is not None else None
    if eventos is not None:
        validar_eventos(eventos, ids_bares, hoy, rep)

    print(f"Validando {os.path.abspath(args.dir)} (hoy = {hoy.isoformat()}, America/Bogota)")
    if rep.arreglos:
        print(f"\nArreglos aplicados ({len(rep.arreglos)}):")
        for m in rep.arreglos:
            print(f"  - {m}")
    if rep.avisos:
        print(f"\nAvisos ({len(rep.avisos)}):")
        for m in rep.avisos:
            print(f"  - {m}")
    if rep.errores:
        print(f"\nErrores ({len(rep.errores)}):")
        for m in rep.errores:
            print(f"  - {m}")

    imprimir_resumen(bares, eventos, hoy)

    if rep.errores:
        print(f"\nRESULTADO: {len(rep.errores)} error(es). Corrígelos y vuelve a validar.")
        return 1
    print("\nRESULTADO: todo bien.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

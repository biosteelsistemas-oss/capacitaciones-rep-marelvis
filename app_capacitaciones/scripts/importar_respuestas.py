"""Importa las respuestas exportadas de Microsoft Forms (carpeta 'respuestas capaci_marelvis').

- Genera src/data/historial.json con todas las respuestas.
- Completa la clave (opción correcta) de las preguntas con puntaje, deduciéndola de la
  columna "Puntos:" (la opción que obtuvo puntos > 0 es la correcta).
- Genera src/data/catalogos.json (procesos, temas, facilitadores) con los valores reales.

Uso: python scripts/importar_respuestas.py
"""
import difflib
import json
import re
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

import openpyxl

sys.stdout.reconfigure(encoding="utf-8")
RAIZ = Path(__file__).resolve().parent.parent
CARPETA = RAIZ.parent / "respuestas capaci_marelvis"
DATA = RAIZ / "src" / "data"


def norm(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def parecido(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def mejor(texto, candidatos, umbral=0.86):
    """Devuelve el índice del candidato más parecido (o None)."""
    n = norm(texto)
    for i, c in enumerate(candidatos):
        if norm(c) == n:
            return i
    puntajes = [parecido(texto, c) for c in candidatos]
    if puntajes and max(puntajes) >= umbral:
        return puntajes.index(max(puntajes))
    return None


formularios = json.loads((DATA / "formularios.json").read_text(encoding="utf-8"))
por_id = {f["id"]: f for f in formularios}


def form_de_archivo(nombre):
    base = re.sub(r"\(\d+-\d+\)", "", Path(nombre).stem).strip(" _")
    base = base.replace("FEEDFOWARD", "FEEDFORWARD")
    idx = mejor(base, [f["titulo"] for f in formularios], 0.8)
    return formularios[idx] if idx is not None else None


META = {"ID", "Hora de inicio", "Hora de finalización", "Correo electrónico", "Nombre", "Total de puntos",
        "Comentarios del cuestionario", "Hora de la última modificación"}


def fecha(v):
    return v.isoformat() if isinstance(v, datetime) else (str(v) if v else None)


historial = []
votos_clave = {}  # (formId, pid) -> {opIndex: [aciertos, fallos]}
catalogos = {"procesos": {}, "temas": {}, "facilitadores": {}}
avisos = []

for archivo in sorted(CARPETA.glob("*.xlsx")):
    form = form_de_archivo(archivo.name)
    if not form:
        avisos.append(f"Sin formulario para {archivo.name}")
        continue
    ws = openpyxl.load_workbook(archivo, data_only=True).worksheets[0]
    filas = list(ws.iter_rows(values_only=True))
    cab = [str(h or "") for h in filas[0]]
    preguntas = form["preguntas"]
    matrices = [p for p in preguntas if p["tipo"] == "matriz"]

    # Mapear columnas -> (pregunta, fila de matriz | None) y columna de puntos
    mapa = {}  # col -> (p, fila)
    puntos_col = {}  # col respuesta -> col puntos
    matriz_actual = None
    ultima = None
    for c, h in enumerate(cab):
        if h in META:
            continue
        m = re.match(r"^(Puntos|Comentarios):\s*(.*)$", h, re.S)
        if m:
            texto = m.group(2)
            im = mejor(texto, [p["texto"] for p in matrices]) if matrices else None
            if im is not None:
                matriz_actual = matrices[im]
            elif m.group(1) == "Puntos" and ultima is not None and mejor(texto, [cab[ultima]], 0.95) is not None:
                puntos_col[ultima] = c
            continue
        usadas = {pp["id"] for pp, fi in mapa.values() if fi is None}
        libres = [p for p in preguntas if p["tipo"] != "matriz" and p["id"] not in usadas]
        ip = mejor(h, [p["texto"] for p in libres])
        if ip is not None:
            p = libres[ip]
            mapa[c] = (p, None)
            ultima = c
            continue
        if matriz_actual is not None:
            fi = mejor(h, matriz_actual["filas"], 0.8)
            if fi is not None:
                mapa[c] = (matriz_actual, fi)
                ultima = c
                continue
        avisos.append(f"{form['titulo']}: columna sin pregunta -> {h[:70]!r}")

    for fila in filas[1:]:
        if not any(fila):
            continue
        reg = {
            "id": f"hist-{form['id']}-{fila[0]}",
            "formId": form["id"],
            "origen": "Microsoft Forms",
            "inicio": fecha(fila[1]),
            "fin": fecha(fila[2]),
            "puntajeForms": fila[cab.index("Total de puntos")] if "Total de puntos" in cab else None,
            "respuestas": {},
            "puntos": {},
        }
        for c, (p, fi) in mapa.items():
            v = fila[c]
            if v is None or str(v).strip() == "":
                continue
            v = str(v).strip()
            if p["tipo"] == "matriz":
                reg["respuestas"].setdefault(p["id"], {})[str(fi)] = v
                continue
            if p["tipo"] == "opcion" and p["opciones"]:
                io = mejor(v, p["opciones"], 0.9)
                if io is not None:
                    v = p["opciones"][io]
                    pc = puntos_col.get(c)
                    pts = fila[pc] if pc is not None else None
                    if p.get("puntos") and isinstance(pts, (int, float)):
                        votos = votos_clave.setdefault((form["id"], p["id"]), {}).setdefault(io, [0, 0])
                        votos[0 if pts > 0 else 1] += 1
            elif p["tipo"] == "orden":
                partes = [x.strip() for x in v.split(";") if x.strip()]
                orden = [mejor(x, p["opciones"], 0.85) for x in partes]
                if None not in orden:
                    v = orden
            if p.get("catalogo"):
                catalogos[p["catalogo"]].setdefault(norm(v), v)
            reg["respuestas"][p["id"]] = v
            pc = puntos_col.get(c)
            if pc is not None and isinstance(fila[pc], (int, float)):
                reg["puntos"][p["id"]] = fila[pc]
        historial.append(reg)
    print(f"{archivo.name}: {len(filas) - 1} respuestas -> {form['id']} ({len(mapa)} columnas mapeadas)")

# Claves deducidas
nuevas = 0
for (fid, pid), votos in votos_clave.items():
    p = next(x for x in por_id[fid]["preguntas"] if x["id"] == pid)
    correctas = [i for i, (ok, _) in votos.items() if ok > 0]
    if len(correctas) == 1:
        if "correcta" in p and p["correcta"] != correctas[0]:
            avisos.append(f"{fid} {pid}: la clave del TXT ({p['correcta']}) no coincide con Forms ({correctas[0]}); se usa Forms")
        if p.get("correcta") != correctas[0]:
            nuevas += 1
        p["correcta"] = correctas[0]
        p["claveFuente"] = "forms"
    elif len(correctas) > 1:
        avisos.append(f"{fid} {pid}: varias opciones con puntos {correctas}")

for f in formularios:
    for p in f["preguntas"]:
        if "correcta" in p and "claveFuente" not in p:
            p["claveFuente"] = "txt" if p["tipo"] != "orden" else "orden"

(DATA / "formularios.json").write_text(json.dumps(formularios, ensure_ascii=False, indent=2), encoding="utf-8")
(DATA / "historial.json").write_text(json.dumps(historial, ensure_ascii=False, indent=1), encoding="utf-8")
cat = {k: sorted(v.values(), key=lambda s: norm(s)) for k, v in catalogos.items()}
(DATA / "catalogos.json").write_text(json.dumps(cat, ensure_ascii=False, indent=2), encoding="utf-8")

print(f"\nTotal respuestas: {len(historial)} | claves nuevas/corregidas: {nuevas}")
print({k: len(v) for k, v in cat.items()})
print("\nCOBERTURA DE CLAVES (preguntas con puntaje):")
for f in formularios:
    calif = [p for p in f["preguntas"] if p.get("puntos")]
    if not calif:
        continue
    sin = [p["id"] for p in calif if "correcta" not in p]
    print(f"  {f['titulo'][:55]:55} {len(calif) - len(sin)}/{len(calif)}  sin clave: {', '.join(sin) or '-'}")
print("\nAVISOS:")
for a in avisos:
    print(" -", a)

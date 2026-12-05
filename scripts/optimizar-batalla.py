"""Convierte las imágenes de combate a WebP reducido. Uso: python scripts/optimizar-batalla.py [--reemplazar]

Sin --reemplazar deja el .webp junto al .png. Con --reemplazar borra el .png después de convertirlo
(los originales quedan en la copia de descargas de quien los generó).
Tamaños: jefes 768 px (se muestran a unos 300-400 px), equipo 512 px, grupo 1024 px de ancho, escenarios 1600 px de ancho.
"""
import sys, glob, os
from PIL import Image

REEMPLAZAR = "--reemplazar" in sys.argv
GRUPOS = [  # (patrón, ancho máximo, calidad, ¿tiene transparencia?)
    ("assets/jefes/golem/*.png", 768, 86, True),
    ("assets/jefes/dragon/*.png", 768, 86, True),
    ("assets/vale/vale_*.png", 512, 86, True),
    ("assets/loki/loki_*.png", 512, 86, True),
    ("assets/haru/haru_*.png", 512, 86, True),
    ("assets/team/team_*.png", 1024, 86, True),
    ("assets/jefes/escenarios/*.png", 1600, 80, False),
]
antes = despues = 0
for patron, ancho, calidad, alfa in GRUPOS:
    for ruta in sorted(glob.glob(patron)):
        imagen = Image.open(ruta)
        imagen = imagen.convert("RGBA" if alfa else "RGB")
        if imagen.width > ancho:
            imagen = imagen.resize((ancho, round(imagen.height * ancho / imagen.width)), Image.LANCZOS)
        destino = os.path.splitext(ruta)[0] + ".webp"
        imagen.save(destino, "WEBP", quality=calidad, method=6, alpha_quality=100 if alfa else 100)
        antes += os.path.getsize(ruta); despues += os.path.getsize(destino)
        print(f"{ruta:52s} {os.path.getsize(ruta)//1024:5d} KB -> {os.path.getsize(destino)//1024:4d} KB  {imagen.size}")
        if REEMPLAZAR: os.remove(ruta)
print(f"TOTAL {antes/1048576:.1f} MB -> {despues/1048576:.1f} MB")

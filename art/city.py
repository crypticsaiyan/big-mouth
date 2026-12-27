"""Shrinks the painted city and the inner worlds for the web: python3 art/city.py <folder with city/ and worlds/>"""
import os, sys
from PIL import Image

root = sys.argv[1]
def save(src, name, size):
    path = f"{root}/{src}.png"
    if not os.path.exists(path): return print("not painted yet:", src)
    Image.open(path).convert("RGB").resize(size, Image.LANCZOS).save(f"public/looks/anime/{name}.webp", quality=86, method=6)
    print(name, os.path.getsize(f"public/looks/anime/{name}.webp") // 1024, "KB")

save("city/sky", "dusk", (2172, 724))
for i in range(1, 9): save(f"city/facade_{i}", f"facade_{i}", (832, 1248))
for w in ("void", "fire", "sea", "grid", "light", "dark"): save(f"worlds/world_{w}", f"world_{w}", (2172, 724))

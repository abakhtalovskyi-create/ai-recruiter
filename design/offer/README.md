# Offer, the cat

The product's hero in 3D. Everything is made by code: the body is a signed-distance field, the fur is groomed in numpy, Blender (as a Python module) renders it.

    python -m venv venv && venv/bin/pip install bpy scikit-image scipy pillow   # needs Python 3.13
    mkdir -p out && venv/bin/python build.py hero out/hero.png --mode alpha --w 1040 --hh 1180 --s 44

- `poses.py`: every scene (`hero knock letter joy care sleep`) and the ones the site uses (`back sit loaf`). A new pose is a few joint positions.
- `--nofur` and `--w 420` give a preview in seconds; a final picture takes a few minutes on 4 cores.
- `crop.py` turns `out/F_back.png`, `out/F_sit.png` and `out/F_loaf.png` (620x700) into `apps/web/public/offer/*.webp` and writes their sizes into `components/scene.tsx`.
- `export.py` writes `live.js` data for the browser version and a GLB without fur. `live.js` here draws it with three.js.

He is always "a cat called Offer" near anything that could be read as a real job offer, and never jokes next to prices, payments or errors.

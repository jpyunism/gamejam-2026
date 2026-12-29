import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from propkit import box, cone, cyl, finish, palette, reset, sphere, torus


# Chaser: dardo de intercepcion. Persigue en linea recta, asi que lo que tiene que leerse
# desde arriba --donde el juego lo mira-- es una punta que viene de frente, con alas en
# flecha que barre hacia atras y dos toberas encendidas.
#
# Convencion de actor: nariz en +X en Blender. El juego la gira a +Z al cargar el Modelo.
def main():
    reset()
    mats = palette()
    plate, trim, dark, accent = mats['plate'], mats['trim'], mats['dark'], mats['accent']
    parts = []
    # --- fuselaje: estrecho, para que el ala sea lo que da la silueta ----------
    parts.append(box('hull', (0.0, 0.0, 0.0), (0.50, 0.132, 0.105), plate))
    parts.append(box('hull_belly', (-0.03, 0.0, -0.058), (0.40, 0.105, 0.022), dark))
    parts.append(box('hull_rear', (-0.315, 0.0, 0.004), (0.19, 0.16, 0.125), trim))
    parts.append(cone('nose', (0.355, 0.0, 0.0), 0.24, 0.066, 0.008, plate, segments=18))
    parts.append(cyl('nose_ring', (0.30, 0.0, 0.0), 0.030, 0.058, accent, segments=18))
    # Banda delantera: el acento de faccion tiene que verse de frente y no solo de costado.
    parts.append(box('nose_band', (0.245, 0.0, 0.0), (0.03, 0.104, 0.096), accent, width=0.002))
    # --- cabina ---------------------------------------------------------
    parts.append(box('canopy', (-0.02, 0.0, 0.066), (0.20, 0.086, 0.046), dark))
    parts.append(box('canopy_spine', (-0.02, 0.0, 0.09), (0.14, 0.03, 0.012), trim, width=0.002))
    # --- alas en flecha: la raiz nace adelante y la punta cae atras ------------
    for side in (-1.0, 1.0):
        parts.append(box('wing%+.0f' % side, (-0.115, side * 0.118, -0.008), (0.36, 0.200, 0.016), plate,
                         width=0.004, rotation=(0.0, 0.0, -side * math.radians(32))))
        parts.append(box('wing_tip%+.0f' % side, (-0.268, side * 0.208, -0.008), (0.09, 0.065, 0.018), trim,
                         width=0.003, rotation=(0.0, 0.0, -side * math.radians(34))))
        parts.append(box('wing_stripe%+.0f' % side, (-0.045, side * 0.092, 0.001), (0.20, 0.036, 0.013), accent,
                         width=0.002, rotation=(0.0, 0.0, -side * math.radians(34))))
    # --- toberas --------------------------------------------------------
    for side in (-1.0, 1.0):
        parts.append(cyl('engine%+.0f' % side, (-0.375, side * 0.078, -0.012), 0.19, 0.044, dark, segments=16))
        parts.append(torus('engine_ring%+.0f' % side, (-0.468, side * 0.078, -0.012), 0.038, 0.009, accent, segments=16))
    # --- deriva y sensores ----------------------------------------------
    parts.append(box('tail_fin', (-0.30, 0.0, 0.092), (0.14, 0.018, 0.115), trim, width=0.003))
    parts.append(box('spine', (-0.08, 0.0, 0.054), (0.24, 0.024, 0.012), accent, width=0.002))
    parts.append(sphere('sensor', (0.275, 0.0, 0.018), 0.018, accent, segments=10, rings=6))
    finish(parts, 'chaser')


main()
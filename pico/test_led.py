# Test de la bande de LED WS2812 : allume les LED une par une.
# Lancer dans Thonny (Run). Ctrl+C pour arrêter : la bande s'éteint.
import time
from machine import Pin
import neopixel

PIN = 15        # GP15 (DIN de la bande, via résistance 330 ohm)
NB = 18         # nombre de LED
LUM = 40        # luminosité 0-255 (garder bas : moins de courant)
PAUSE = 0.25    # secondes entre deux LED

np = neopixel.NeoPixel(Pin(PIN), NB)

def tout_eteint():
    for i in range(NB):
        np[i] = (0, 0, 0)
    np.write()

def une_par_une(couleur, nom, cumul=False):
    """Allume la LED 0, puis 1, puis 2... Si cumul=False, une seule LED allumée à la fois."""
    print(nom)
    tout_eteint()
    for i in range(NB):
        if not cumul:
            tout_eteint()
        np[i] = couleur
        np.write()
        print("  LED", i)
        time.sleep(PAUSE)

try:
    tout_eteint()
    time.sleep(0.5)
    while True:
        # 1) une LED à la fois, en rouge puis vert puis bleu (vérifie l'ordre des couleurs)
        une_par_une((LUM, 0, 0), "Rouge, une LED à la fois")
        une_par_une((0, LUM, 0), "Vert, une LED à la fois")
        une_par_une((0, 0, LUM), "Bleu, une LED à la fois")
        # 2) la bande se remplit en blanc (vérifie qu'aucune LED n'est morte)
        une_par_une((LUM, LUM, LUM), "Blanc cumulatif", cumul=True)
        time.sleep(1)
        # 3) tout rouge, vert, bleu
        for nom, c in (("Tout rouge", (LUM, 0, 0)), ("Tout vert", (0, LUM, 0)), ("Tout bleu", (0, 0, LUM))):
            print(nom)
            for i in range(NB):
                np[i] = c
            np.write()
            time.sleep(1)
        tout_eteint()
        time.sleep(1)
except KeyboardInterrupt:
    pass
finally:
    tout_eteint()
    print("Fini, bande éteinte.")

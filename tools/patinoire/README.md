# Atelier de la patinoire 3D

Ces scripts fabriquent les images et le modèle de `apps/web/src/features/play3d/assets/`.
Ils ne tournent pas dans l'application : on les relance seulement pour changer le décor ou les joueurs.

Dossier de travail attendu : `/opt/w` (Python 3.13, `pip install bpy==5.2.6 numpy pillow scipy`), avec
`export BLENDER_USER_RESOURCES=/opt/w/blend` et, dedans :

- l'extension MPFB 2.0.18 (outil, licence GPL, non distribuée ici) et les packs MakeHuman
  « system assets » et « hair01 » (CC0) décompressés dans ses données ;
- `acg/` : textures ambientCG Planks012, Concrete034, Wood049 (CC0), une par dossier ;
- `tex/logo.png` : le logo de ce dossier.

| Ordre | Script                              | Rôle                                                          |
| ----- | ----------------------------------- | ------------------------------------------------------------- |
| 1     | `cloths.py`, `fans.py`              | douze spectateurs assis                                       |
| 2     | `arena.py`                          | gradins, public, charpente, baies, lampes                     |
| 3     | `bake.py -- 0 1 32`, `1 1 32`       | la salle vue tout le long de la glace (`broom.osl`), 10 min   |
| 4     | `bake.py -- toit 1 24`              | la charpente vue de la glace                                  |
| 5     | `player1.py`, `player2.py`          | squelette en position de patineur, protections, tenue simulée |
| 6     | `gear.py`, `goalie.py`              | tête, casque, grille, cheveux, gants, patins, crosse, gardien |
| 7     | `dress.py`, `paint.py`, `export.py` | patrons du tissu, dessin du maillot, fichier `joueur.bin`     |
| 8     | `pub.py <dossier assets>`           | copie dans l'application                                      |

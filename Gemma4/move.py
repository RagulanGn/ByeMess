#!/usr/bin/env python3
import sys
import shutil
from pathlib import Path

def deplacer_fichier(fichier: str, dossier: str):
    fichier_path = Path(fichier)
    dossier_path = Path(dossier)

    if not fichier_path.is_file():
        print(f"Erreur : le fichier '{fichier}' n'existe pas.")
        sys.exit(1)

    if not dossier_path.exists():
        print(f"Le dossier '{dossier}' n'existe pas, création en cours...")
        dossier_path.mkdir(parents=True, exist_ok=True)
    elif not dossier_path.is_dir():
        print(f"Erreur : '{dossier}' existe mais n'est pas un dossier.")
        sys.exit(1)

    destination = dossier_path / fichier_path.name

    try:
        shutil.move(str(fichier_path), str(destination))
        print(f"Fichier déplacé avec succès vers '{destination}'.")
    except Exception as e:
        print(f"Erreur lors du déplacement du fichier : {e}")
        sys.exit(1)


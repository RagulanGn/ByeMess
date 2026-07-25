#!/usr/bin/env python3
"""
Parse tous les fichiers d'un dossier (et sous-dossiers) donné en argument.

Usage:
    python parse_dossier.py /chemin/vers/le/dossier
    python parse_dossier.py /chemin/vers/le/dossier --no-recursive
"""

import argparse
import json
import os
import sys
import csv
from pathlib import Path
from pypdf import PdfReader
from openpyxl import load_workbook
import pandas as pd
from docx import Document as DocxDocument

from .gemma4 import choisir_dossier
from .move import deplacer_fichier

DOSSIERS_DISPONIBLE = ["VACANCE", "ADMINISTRATIF", "WORK", "UNKNOW", "FRIENDS"]

def parse_txt(path):
    """Parse un fichier texte : retourne nb de lignes + aperçu."""
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()
    apercu = "".join(lines[:5]).strip()
    return {"nb_lignes": len(lines), "apercu": apercu}


def parse_json_file(path):
    """Parse un fichier JSON : retourne le type de structure et un résumé."""
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        data = json.load(f)
    if isinstance(data, dict):
        return {"type": "objet", "cles": list(data.keys())[:10]}
    elif isinstance(data, list):
        return {"type": "liste", "nb_elements": len(data)}
    return {"type": type(data).__name__}


def parse_csv_file(path):
    """Parse un fichier CSV : retourne colonnes + nb de lignes."""
    with open(path, "r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.reader(f)
        rows = list(reader)
    colonnes = rows[0] if rows else []
    return {"colonnes": colonnes, "nb_lignes": max(len(rows) - 1, 0)}

 
def parse_pdf(path, nb_caracteres_apercu=500):
    """
    Parse un fichier PDF : nombre de pages, métadonnées et aperçu du texte.
 
    nb_caracteres_apercu : nombre de caractères de texte à inclure dans l'aperçu
                           (mettre None pour récupérer tout le texte).
    """
    reader = PdfReader(path)
 
    # Métadonnées (peuvent être vides selon le PDF)
    meta = reader.metadata or {}
    infos = {
        "nb_pages": len(reader.pages),
        "titre": meta.title if meta else None,
        "auteur": meta.author if meta else None,
    }
 
    # Extraction du texte, page par page
    texte_complet = ""
    for page in reader.pages:
        texte_page = page.extract_text() or ""
        texte_complet += texte_page + "\n"
 
    texte_complet = texte_complet.strip()
    infos["nb_caracteres_texte"] = len(texte_complet)
 
    if nb_caracteres_apercu is not None:
        infos["apercu"] = texte_complet[:nb_caracteres_apercu]
    else:
        infos["texte"] = texte_complet
 
    return infos

def parse_excel(path):
    """
    Parse un fichier Excel/LibreOffice Calc (.xlsx, .xlsm).
 
    Retourne, pour chaque feuille : ses dimensions et les titres
    (valeurs de la première ligne).
    """
    # data_only=True -> on récupère les valeurs calculées (pas les formules).
    # Nécessite que le fichier ait déjà été ouvert/enregistré au moins une
    # fois par Excel ou LibreOffice, sinon les cellules à formule renvoient None.
    classeur = load_workbook(path, data_only=True, read_only=True)
 
    feuilles = {}
    for nom_feuille in classeur.sheetnames:
        feuille = classeur[nom_feuille]
        premiere_ligne = next(feuille.iter_rows(values_only=True), ())
 
        feuilles[nom_feuille] = {
            "nb_lignes": feuille.max_row,
            "nb_colonnes": feuille.max_column,
            "titres": list(premiere_ligne),
        }
 
    classeur.close()
 
    return {
        "nb_feuilles": len(classeur.sheetnames),
        "noms_feuilles": classeur.sheetnames,
        "feuilles": feuilles,
    }
 
 
def parse_ods(path):
    """
    Parse un fichier .ods (format natif LibreOffice Calc / OpenOffice Calc).
 
    Retourne, pour chaque feuille : ses dimensions et les titres
    (valeurs de la première ligne). Utilise pandas + le moteur 'odf'
    (paquet odfpy).
    """
    # sheet_name=None -> renvoie un dict {nom_feuille: DataFrame} pour toutes les feuilles
    feuilles_brutes = pd.read_excel(path, sheet_name=None, engine="odf", header=None)
 
    feuilles = {}
    for nom_feuille, df in feuilles_brutes.items():
        titres = df.iloc[0].tolist() if len(df) > 0 else []
        feuilles[nom_feuille] = {
            "nb_lignes": len(df),
            "nb_colonnes": len(df.columns),
            "titres": titres,
        }
 
    return {
        "nb_feuilles": len(feuilles_brutes),
        "noms_feuilles": list(feuilles_brutes.keys()),
        "feuilles": feuilles,
    }

def parse_docx(path, nb_caracteres_apercu=500):
    """
    Parse un fichier Word moderne (.docx uniquement — pas le vieux .doc binaire).
 
    Retourne le nombre de paragraphes, de tableaux, et un aperçu du texte.
 
    nb_caracteres_apercu : nombre de caractères à inclure dans l'aperçu
                           (mettre None pour récupérer tout le texte).
    """
    document = DocxDocument(path)
 
    paragraphes = [p.text for p in document.paragraphs if p.text.strip()]
    texte_complet = "\n".join(paragraphes)
 
    infos = {
        "nb_paragraphes": len(paragraphes),
        "nb_tableaux": len(document.tables),
        "nb_caracteres_texte": len(texte_complet),
    }
 
    if nb_caracteres_apercu is not None:
        infos["apercu"] = texte_complet[:nb_caracteres_apercu]
    else:
        infos["texte"] = texte_complet
 
    return infos

def parse_generic(path):
    """Fichier non reconnu : on donne juste la taille."""
    return {"taille_octets": os.path.getsize(path)}


# Association extension -> fonction de parsing
PARSERS = {
    ".txt": parse_txt,
    ".md": parse_txt,
    ".log": parse_txt,
    ".json": parse_json_file,
    ".csv": parse_csv_file,
    ".pdf": parse_pdf,
    ".xlsx": parse_excel,
    ".xlsm": parse_excel,
    ".ods": parse_ods,
    ".docx": parse_docx
}


def parse_fichier(path):
    """Choisit le bon parser selon l'extension et gère les erreurs."""
    ext = Path(path).suffix.lower()
    parser = PARSERS.get(ext, parse_generic)
    try:
        resultat = parser(path)
    except Exception as e:
        resultat = {"erreur": str(e)}
    return {
        "fichier": str(path),
        "extension": ext or "(aucune)",
        "resultat": resultat,
    }


def parcourir_dossier(dossier, recursif=True):
    """Parcourt le dossier et parse chaque fichier trouvé."""
    resultats = []
    dossier = Path(dossier)

    if not dossier.exists():
        print(f"Erreur : le chemin '{dossier}' n'existe pas.", file=sys.stderr)
        sys.exit(1)
    if not dossier.is_dir():
        print(f"Erreur : '{dossier}' n'est pas un dossier.", file=sys.stderr)
        sys.exit(1)

    if recursif:
        fichiers = [p for p in dossier.rglob("*") if p.is_file()]
    else:
        fichiers = [p for p in dossier.iterdir() if p.is_file()]

    for f in sorted(fichiers):

        data = parse_fichier(f)
        resultats.append(data)
        dossier_choisi = choisir_dossier(data, DOSSIERS_DISPONIBLE)

        # Un modèle local répond parfois à côté de la liste ("UNNKNOW", "FKVACPE").
        # Sans ce garde-fou on créerait un dossier portant ce nom-là.
        if dossier_choisi not in DOSSIERS_DISPONIBLE:
            print(f"⚠️ Dossier hors liste '{dossier_choisi}', repli sur UNKNOW.")
            dossier_choisi = "UNKNOW"

        dossier_cible = dossier / dossier_choisi
        # Un fichier déjà rangé au bon endroit : shutil.move() échouerait sur
        # une destination identique à la source.
        if Path(data["fichier"]).parent.resolve() != dossier_cible.resolve():
            deplacer_fichier(data["fichier"], str(dossier_cible))
        print(json.dumps({"dossier": dossier_choisi}, ensure_ascii=False, indent=2))

    return resultats


def parsing():
    parser = argparse.ArgumentParser(
        description="Parse tous les fichiers d'un dossier donné."
    )
    parser.add_argument("dossier", help="Chemin du dossier à parser")
    parser.add_argument(
        "--no-recursive",
        action="store_true",
        help="Ne pas descendre dans les sous-dossiers",
    )
    parser.add_argument(
        "--json-output",
        help="Chemin d'un fichier où sauvegarder les résultats en JSON",
    )
    args = parser.parse_args()

    resultats = parcourir_dossier(args.dossier, recursif=not args.no_recursive)

    # print(f"\n{len(resultats)} fichier(s) trouvé(s) dans '{args.dossier}'\n")
    # for r in resultats:
    #     print(f"- {r['fichier']} [{r['extension']}]")
    #     print(f"    {r['resultat']}")

    if args.json_output:
        with open(args.json_output, "w", encoding="utf-8") as f:
            json.dump(resultats, f, ensure_ascii=False, indent=2)
        print(f"\nRésultats sauvegardés dans '{args.json_output}'")


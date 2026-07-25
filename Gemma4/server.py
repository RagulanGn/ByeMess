#!/usr/bin/env python3
"""
Serveur HTTP qui expose le classement Gemma 4 au frontend Cartograph.

Cartograph (Next.js) appelle POST /analyze avec la liste de fichiers produite
par son scan, et attend un AnalysisResult {nodes, edges, moves}. Ce module fait
la traduction dans les deux sens :

    ScannedFile[] -> parse_fichier() -> choisir_dossier() -> AnalysisResult

L'inférence reste celle de Gemma4/gemma4.py : un appel Ollama par fichier, qui
choisit un dossier parmi DOSSIERS_DISPONIBLE. Ce serveur ne déplace rien — la
route /api/apply de Cartograph s'en charge, après validation par l'utilisateur.

Usage:
    uv run python -m Gemma4.server
    GEMMA_MODEL=gemma3:1b uv run python -m Gemma4.server

Variables d'environnement:
    GEMMA_HOST       interface d'écoute        (défaut 127.0.0.1)
    GEMMA_PORT       port d'écoute             (défaut 8077)
    GEMMA_MODEL      modèle Ollama             (défaut gemma4:e2b, cf. gemma4.py)
    GEMMA_WORKERS    classements en parallèle  (défaut 2)
    GEMMA_MAX_FILES  fichiers par requête      (défaut 60)
"""

import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .gemma4 import MODELE, choisir_dossier
from .parsing import DOSSIERS_DISPONIBLE, parse_fichier

HOTE = os.environ.get("GEMMA_HOST", "127.0.0.1")
PORT = int(os.environ.get("GEMMA_PORT", "8077"))
WORKERS = max(1, int(os.environ.get("GEMMA_WORKERS", "2")))
MAX_FICHIERS = max(1, int(os.environ.get("GEMMA_MAX_FILES", "60")))

# Cartograph tronque déjà ses aperçus à 500 caractères ; on garde la même borne
# pour les fichiers qu'on reparse nous-mêmes, sinon un PDF de 40 pages ferait
# exploser le prompt d'un modèle local.
APERCU_MAX = 500

# Repli quand le modèle répond autre chose qu'un dossier de la liste.
DOSSIER_INCONNU = "UNKNOW" if "UNKNOW" in DOSSIERS_DISPONIBLE else DOSSIERS_DISPONIBLE[-1]


def _log(message: str) -> None:
    print(f"[gemma4] {message}", file=sys.stderr, flush=True)


def _infos_fichier(fichier: dict) -> dict:
    """
    Construit le dict attendu par construire_prompt() à partir d'un ScannedFile.

    Cartograph ne lit d'aperçu que pour une dizaine d'extensions texte, donc un
    PDF ou un .docx arrive avec snippet=null. Quand le fichier est lisible sur
    le disque, on le repasse dans parse_fichier() : c'est tout l'intérêt de
    brancher ce backend-ci plutôt que d'envoyer le nom de fichier tout seul.
    """
    chemin = fichier.get("path") or ""
    extension = (fichier.get("ext") or "").lower()

    resultat: dict = {}
    if chemin and os.path.isfile(chemin):
        parse = parse_fichier(chemin)
        # parse_fichier() renvoie {"erreur": ...} plutôt que de lever.
        if "erreur" not in parse.get("resultat", {}):
            resultat = dict(parse["resultat"])
            extension = parse["extension"] if parse["extension"] != "(aucune)" else extension

    # Aperçu : celui du parser s'il existe, sinon celui du scan Cartograph.
    apercu = resultat.get("apercu") or resultat.get("texte") or fichier.get("snippet") or ""
    resultat["apercu"] = str(apercu)[:APERCU_MAX]
    resultat.setdefault("nb_caracteres_texte", len(resultat["apercu"]))
    resultat.setdefault("taille_octets", fichier.get("size"))

    return {
        "fichier": fichier.get("name") or os.path.basename(chemin) or chemin,
        "extension": extension or "(aucune)",
        "resultat": resultat,
    }


def _resume(infos: dict, dossier: str) -> str:
    """Une phrase factuelle sur le fichier, affichée dans le panneau latéral."""
    res = infos["resultat"]
    morceaux = []

    if res.get("nb_pages"):
        morceaux.append(f"{res['nb_pages']} pages")
    if res.get("nb_paragraphes"):
        morceaux.append(f"{res['nb_paragraphes']} paragraphes")
    if res.get("nb_feuilles"):
        morceaux.append(f"{res['nb_feuilles']} feuilles")
    if res.get("nb_lignes"):
        morceaux.append(f"{res['nb_lignes']} lignes")
    if res.get("nb_caracteres_texte"):
        morceaux.append(f"{res['nb_caracteres_texte']} caractères de texte")
    if not morceaux and res.get("taille_octets"):
        morceaux.append(f"{res['taille_octets']} octets")

    detail = ", ".join(morceaux) if morceaux else "aucun contenu lisible extrait"
    return f"{infos['extension']} — {detail}. Classé dans {dossier} par {MODELE}."


def _racine_commune(chemins: list[str]) -> str:
    """
    Dossier parent commun à tous les fichiers scannés.

    /api/apply refuse tout move dont la source ou la destination sort de la
    racine qu'il reçoit du frontend. Le contrat LLMProvider.analyze() ne
    transporte pas cette racine, donc on la redéduit des chemins eux-mêmes :
    elle est toujours à l'intérieur de la racine scannée, jamais au-dessus.
    """
    dossiers = [os.path.dirname(os.path.abspath(c)) for c in chemins if c]
    if not dossiers:
        return ""
    try:
        return os.path.commonpath(dossiers)
    except ValueError:
        # Chemins sur des lecteurs différents (Windows) : pas de racine commune.
        return ""


def _classer(fichier: dict) -> dict:
    """Un fichier -> un dossier. C'est ici qu'a lieu l'appel au modèle."""
    infos = _infos_fichier(fichier)
    dossier = choisir_dossier(infos, DOSSIERS_DISPONIBLE)

    if dossier not in DOSSIERS_DISPONIBLE:
        _log(f"réponse hors liste pour {infos['fichier']!r} : {dossier!r} -> {DOSSIER_INCONNU}")
        dossier = DOSSIER_INCONNU

    return {"fichier": fichier, "infos": infos, "dossier": dossier}


def analyser(fichiers: list[dict]) -> dict:
    """ScannedFile[] -> AnalysisResult, en réutilisant le classement de Gemma."""
    retenus = fichiers[:MAX_FICHIERS]
    if len(fichiers) > MAX_FICHIERS:
        _log(
            f"{len(fichiers)} fichiers reçus, seuls les {MAX_FICHIERS} premiers sont "
            f"classés (GEMMA_MAX_FILES). Le reste est ignoré."
        )

    debut = time.monotonic()
    _log(f"classement de {len(retenus)} fichiers avec {MODELE} ({WORKERS} en parallèle)")

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        classements = list(pool.map(_classer, retenus))

    racine = _racine_commune([c["fichier"].get("path", "") for c in classements])

    noeuds, deplacements = [], []
    par_dossier: dict[str, list[str]] = {}

    for classement in classements:
        fichier, infos, dossier = classement["fichier"], classement["infos"], classement["dossier"]
        chemin = fichier.get("path") or ""
        nom = fichier.get("name") or os.path.basename(chemin)

        noeuds.append(
            {
                "id": chemin,
                "label": nom,
                "summary": _resume(infos, dossier),
                "cluster": dossier,
            }
        )
        par_dossier.setdefault(dossier, []).append(chemin)

        if racine:
            destination = os.path.join(racine, dossier, nom)
            # Un fichier déjà rangé au bon endroit n'a pas besoin d'un move.
            if os.path.abspath(destination) != os.path.abspath(chemin):
                deplacements.append(
                    {
                        "from": chemin,
                        "to": destination,
                        "reason": f"{MODELE} classe ce fichier dans {dossier}.",
                    }
                )

    # Le modèle ne produit qu'un dossier par fichier, jamais de relation. On
    # relie donc chaque dossier en étoile autour de son premier fichier : assez
    # pour que le graphe ait des arêtes, sans inventer de lien qui n'existe pas.
    aretes = [
        {"source": membres[0], "target": autre, "label": f"même dossier ({dossier})"}
        for dossier, membres in par_dossier.items()
        for autre in membres[1:]
    ]

    _log(
        f"terminé en {time.monotonic() - debut:.1f}s — "
        f"{len(noeuds)} noeuds, {len(aretes)} arêtes, {len(deplacements)} déplacements"
    )
    return {"nodes": noeuds, "edges": aretes, "moves": deplacements}


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _repondre(self, code: int, charge: dict) -> None:
        corps = json.dumps(charge, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self) -> None:
        if self.path.rstrip("/") in ("/health", ""):
            self._repondre(
                200,
                {
                    "status": "ok",
                    "model": MODELE,
                    "folders": DOSSIERS_DISPONIBLE,
                    "workers": WORKERS,
                    "maxFiles": MAX_FICHIERS,
                },
            )
        else:
            self._repondre(404, {"error": f"Route inconnue : {self.path}"})

    def do_POST(self) -> None:
        if self.path.rstrip("/") != "/analyze":
            self._repondre(404, {"error": f"Route inconnue : {self.path}"})
            return

        try:
            taille = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self._repondre(400, {"error": "Content-Length invalide."})
            return

        try:
            corps = json.loads(self.rfile.read(taille) or b"{}")
        except (json.JSONDecodeError, UnicodeDecodeError) as err:
            self._repondre(400, {"error": f"Le corps doit être du JSON : {err}"})
            return

        fichiers = corps.get("files") if isinstance(corps, dict) else None
        if not isinstance(fichiers, list):
            self._repondre(400, {"error": '"files" est requis et doit être un tableau.'})
            return
        if not fichiers:
            self._repondre(400, {"error": '"files" est vide, rien à classer.'})
            return
        if not all(isinstance(f, dict) for f in fichiers):
            self._repondre(400, {"error": '"files" doit contenir des objets ScannedFile.'})
            return

        try:
            self._repondre(200, analyser(fichiers))
        except Exception as err:  # noqa: BLE001 — remonté tel quel au frontend
            _log(f"échec de l'analyse : {type(err).__name__}: {err}")
            self._repondre(502, {"error": f"{type(err).__name__}: {err}"})

    def log_message(self, format: str, *args) -> None:
        _log(format % args)


def main() -> None:
    serveur = ThreadingHTTPServer((HOTE, PORT), Handler)
    _log(f"écoute sur http://{HOTE}:{PORT} — modèle {MODELE}, dossiers {DOSSIERS_DISPONIBLE}")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        _log("arrêt")
    finally:
        serveur.server_close()


if __name__ == "__main__":
    main()

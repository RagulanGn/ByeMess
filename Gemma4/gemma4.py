import json
import os
import ollama

# adapte au nom exact de ton modèle installé (ex: "gemma3:4b", "gemma2:9b", ...)
# Surchargeable par GEMMA_MODEL : gemma4:e2b pèse 7,2 Go et ne tient pas sur
# toutes les machines, alors que le contrat de classement reste le même.
MODELE = os.environ.get("GEMMA_MODEL") or "gemma4:e2b"


def construire_prompt(fichier_info: dict, dossiers: list[str]) -> str:
    """Construit le prompt envoyé au modèle à partir des infos du fichier et de la liste des dossiers."""
    liste_dossiers = "\n".join(f"- {d}" for d in dossiers)

    return f"""Tu es un assistant de classement de fichiers.

Voici les informations sur un fichier à classer :
- Nom du fichier : {fichier_info.get("fichier")}
- Extension : {fichier_info.get("extension")}
- Nombre de paragraphes : {fichier_info.get("resultat", {}).get("nb_paragraphes")}
- Nombre de tableaux : {fichier_info.get("resultat", {}).get("nb_tableaux")}
- Nombre de caractères de texte : {fichier_info.get("resultat", {}).get("nb_caracteres_texte")}
- Aperçu du contenu : {fichier_info.get("resultat", {}).get("apercu")}

Voici la liste des dossiers disponibles :
{liste_dossiers}

Choisis le dossier le plus approprié pour ranger ce fichier, uniquement parmi la liste ci-dessus.
Réponds UNIQUEMENT avec le nom exact du dossier choisi, sans aucune explication ni texte supplémentaire.
"""


def choisir_dossier(fichier_info: dict, dossiers: list[str]) -> str:
    """Interroge le modèle et retourne le dossier choisi parmi la liste, avec une vérification de cohérence."""
    prompt = construire_prompt(fichier_info, dossiers)
    
    response = ollama.chat(model=MODELE, messages=[
        {"role": "user", "content": prompt}
    ])

    reponse_brute = response["message"]["content"].strip()
    
    # Vérification : on s'assure que la réponse correspond bien à un dossier de la liste
    for dossier in dossiers:
        if dossier.strip().lower() == reponse_brute.strip().lower():
            return dossier

    # Si le modèle a répondu avec du texte autour du nom du dossier, on cherche une correspondance partielle
    for dossier in dossiers:
        if dossier.lower() in reponse_brute.lower():
            return dossier

    # Aucune correspondance trouvée : on retourne la réponse brute pour inspection manuelle
    print(f"⚠️ Réponse du modèle non reconnue dans la liste des dossiers : '{reponse_brute}'")
    return reponse_brute



    # dossier_choisi = choisir_dossier(fichier_exemple, dossiers_disponibles)
    # print(json.dumps({"dossier": dossier_choisi}, ensure_ascii=False, indent=2))
<h1 align="center">
  <img src="docs/logo.png" alt="rockfilon" width="720">
</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/PennecStv/rockfilon.io?style=flat-square&labelColor=1c1512&label=licence&color=ffc65c" alt="Licence MIT"></a>
  <img src="https://img.shields.io/github/last-commit/PennecStv/rockfilon.io?style=flat-square&labelColor=1c1512&label=dernier%20commit&color=ffc65c" alt="Dernier commit">
  <img src="https://img.shields.io/badge/langue-fran%C3%A7ais-ffc65c?style=flat-square&labelColor=1c1512" alt="Langue : français">
  <br>
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&labelColor=1c1512&logo=python&logoColor=white" alt="Python 3.12">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&labelColor=1c1512&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&labelColor=1c1512&logo=postgresql&logoColor=white" alt="PostgreSQL 17">
  <img src="https://img.shields.io/badge/tests-pytest-0A9EDC?style=flat-square&labelColor=1c1512&logo=pytest&logoColor=white" alt="Tests pytest">
  <br>
  <img src="https://img.shields.io/badge/React-19-087EA4?style=flat-square&labelColor=1c1512&logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&labelColor=1c1512&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&labelColor=1c1512&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&labelColor=1c1512&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&labelColor=1c1512&logo=docker&logoColor=white" alt="Docker">
</p>

Jeu quotidien de culture générale en français : chaque jour, 7 questions ouvertes. Les réponses évidentes grattent la surface, les réponses valides mais rares font creuser profond.

Le principe s'inspire de krillion.io. Le code, les textes et l'identité visuelle (une mine en pixel art) sont propres à rockfilon.

## Le jeu

- **7 questions par jour**, les mêmes pour tout le monde, renouvelées à minuit (heure de Paris), tirées dans des thèmes variés (cuisine, nature, géographie, culture, sciences, sport, société…).
- **45 secondes** pour répondre, dès que la question s'affiche et sans compte à rebours affiché : la lampe du mineur ne faiblit que dans les 10 dernières secondes. Le temps est vérifié par le serveur.
- **Une réponse inconnue ne coûte rien** : elle est refusée, la pioche rebondit et le joueur corrige ou tente autre chose. Seul le temps écoulé vaut 0 point.
- **Suggestions pendant la saisie** : dès 3 lettres, le jeu propose les réponses valides proches de ce qui est tapé (fautes de frappe comprises). `Entrée` creuse avec la suggestion surlignée (flèches pour en choisir une autre). Les suggestions viennent du serveur, seulement pour la question en cours et seulement quand la réponse est presque tapée : impossible de s'en servir pour lister les réponses.
- **Pas de comptes** : un joueur est reconnu par un identifiant gardé dans son navigateur. Rien n'empêche donc un tricheur de finir la plongée dans une fenêtre privée pour voir les réponses du jour avant de jouer pour de vrai. Le jeu ne cherche pas à l'empêcher : il faudrait des comptes.
- Une réponse valide rapporte des points selon sa rareté et fait descendre de `points × 4` mètres :

| Minerai | Points | Sens |
|---|---|---|
| Charbon | 5 | réponse évidente |
| Fer | 15 | courante |
| Or | 35 | peu courante |
| Émeraude | 60 | rare |
| Diamant | 85 | très rare |
| Béryl rouge | 100 | la pépite du jour, une par question, choisie à la main |

- **Le mineur creuse en direct**, à la pioche : la caméra le suit à travers les couches (argile, calcaire, grès, granite…), elle franchit une à une les lignes de palier avec un son qui monte, puis le minerai est révélé (secousse et éclair pour les gemmes). Des repères réels jalonnent le puits : les catacombes à 20 m, la tour Eiffel à l'envers à 330 m, le Burj Khalifa à 828 m…
- **Le bilan** : profondeur, classement du jour, la pépite de chaque question, les trouvailles rares des autres, et **la liste complète des réponses valides rangées par minerai**, avec la part des joueurs qui les ont données et un champ de recherche. Résultat à partager sans spoiler.
- **L'accueil** affiche la série de jours joués, le record et la collection de minerais ; **les archives** permettent de consulter les plongées passées et toutes leurs réponses.

Tous ces réglages sont dans `rockfilon/config.py`.

## Stack

- **Backend** : Python 3.12, FastAPI, PostgreSQL (SQLAlchemy 2, Alembic), géré avec [uv](https://docs.astral.sh/uv/).
- **Front** : Vite, React, TypeScript, Tailwind CSS v4, Motion. Le décor (ciel animé, terrain, mineur) est dessiné en pixel art sur un canvas ; police VT323.
- **Contenu** : pipeline Python qui construit les listes de réponses depuis Wikidata et des listes manuelles.

```
rockfilon/      API, modèles, normalisation des réponses (text.py), pipeline, CLI
content/        questions (YAML), listes manuelles, scores relus, JSON construits, rapports
web/            le site (Vite + React)
alembic/        migrations
tests/          pytest
scripts/        partager.ps1 (tunnel de test), logo.py (régénère docs/logo.png depuis les sprites du site)
docs/           logo
```

## Lancer le projet

Prérequis : Docker Desktop, uv et Node 24.

```bash
docker compose up
```

Cette commande démarre Postgres, applique les migrations, charge les questions construites, puis sert l'API et le site sur **http://127.0.0.1:8000**.

Pour travailler sur le front avec rechargement à chaud, en laissant l'API tourner :

```bash
cd web
npm install
npm run dev        # http://localhost:5173, /api est relayé vers 127.0.0.1:8000
```

Pour lancer les tests :

```bash
docker compose up -d db   # les tests d'API ont besoin de Postgres, sinon ils sont sautés
uv run pytest
```

## Ajouter une question

1. Crée `content/questions/<id>.yaml` :

   ```yaml
   id: instruments-a-cordes
   prompt: "Cite un instrument à cordes"
   categorie: musique
   sources:
     - type: wikidata_sparql          # doit sélectionner ?item et ?label ; ?alias, ?article, ?sitelinks au choix
       query: |
         SELECT ?item ?label ?alias ?sitelinks WHERE { … }
     - type: liste_manuelle           # une réponse par ligne : « libellé | alias | alias »
       fichier: extras/instruments-a-cordes.txt
   rarete: sitelinks                  # lexique | pageviews | sitelinks | llm
   pepite: "épinette des Vosges"      # le béryl rouge
   exclure: [cordophone]              # libellés à écarter
   alias:                             # alias de confiance ; ils peuvent absorber une autre réponse
     guitare basse: [basse électrique]
   quantiles: [0.97, 0.90, 0.75, 0.50]  # facultatif : seuils charbon / fer / or / émeraude
   ```

   Une liste manuelle fait foi sur Wikidata. Avec `enrichir_seulement: true`, une source Wikidata n'apporte que des alias aux réponses déjà connues.

2. Construis la question et relis son rapport :

   ```bash
   uv run rockfilon build <id>      # -> content/build/<id>.json et content/reports/<id>.md
   ```

   Le rapport donne le nombre de réponses, la répartition par palier, les réponses sans score, les pièges à fautes de frappe et des exemples par palier. Les requêtes Wikidata et Pageviews sont mises en cache dans `content/.cache/`.

   Pour un thème sans source fiable de popularité, `rarete: llm` s'appuie uniquement sur le fichier de scores décrit ci-dessous : c'est ainsi qu'ont été écrites la plupart des questions (fromages, desserts, métiers, oiseaux…).

3. Si la rareté calculée sonne faux, corrige-la dans `content/scores/<id>.csv`. Ce fichier contient une ligne `reponse;score;justification` par réponse, avec un score de 0 à 100, où 100 signifie que tout le monde la cite. Il l'emporte sur la source automatique, et `rarete: llm` l'utilise seul.

4. Charge la question en base :

   ```bash
   uv run rockfilon load <id>
   ```

### Administration

```bash
uv run rockfilon planning                          # les 30 prochains jours, alerte si le planning s'épuise
uv run rockfilon schedule 2026-12-01 id1 … id7     # planifie les 7 questions d'un jour
uv run rockfilon pepite <id> "réponse"             # change la pépite, puis build + load
uv run rockfilon add <id> "réponse" [alias…] [--score 40]   # réponse oubliée ou alias signalé par un joueur
```

Un jour sans planning, le serveur tire automatiquement 7 questions parmi les moins récemment jouées.

## Faire tester à distance

```powershell
.\scripts\partager.ps1
```

Le script lance l'API et le site dans Docker, puis ouvre un tunnel Cloudflare gratuit et sans compte. Il affiche une adresse `https://….trycloudflare.com` à envoyer ; `Ctrl+C` coupe le tunnel. Seul le port 8000 est exposé, et l'adresse change à chaque lancement.

## Déployer

Le `Dockerfile` produit une seule image : le site est construit puis servi par l'API, sur la même origine. Il faut :

1. **Une base PostgreSQL**, managée ou non.
2. **L'image lancée** sur n'importe quel hébergeur de conteneurs, avec la variable `DATABASE_URL=postgresql+psycopg://utilisateur:motdepasse@hôte:5432/base`. Au démarrage, elle applique les migrations (`alembic upgrade head`) et sert le jeu sur le port 8000.
3. **Le contenu chargé** une première fois, puis à chaque nouvelle question :

   ```bash
   docker run --rm -e DATABASE_URL=… <image> rockfilon load
   ```

Avant l'ouverture au public, fixe `LAUNCH_DATE` dans `rockfilon/config.py` : c'est la date de la plongée n°1.

## Données et licences

- Réponses : [Wikidata](https://www.wikidata.org) (CC0) et listes manuelles du projet.
- Rareté : [Lexique 3](http://www.lexique.org), statistiques de consultation de Wikipédia (API Wikimedia), nombre de liens interlangues Wikidata, et scores relus à la main.
- Police : VT323, sous licence SIL Open Font License.
- Code : licence MIT, voir `LICENSE`.

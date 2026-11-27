# Calendrier du temps

Application personnelle pour remplir, pour un enfant, une grille hebdomadaire (lundi à dimanche, 6 h à minuit, créneaux de 30 min) en peignant les cases avec des catégories colorées. Les cases vides représentent le temps libre ; celles situées dans les plages horaires efficaces apparaissent en « zone travail » (pêche hachuré).

- Objectifs de la semaine, bilan des heures par catégorie, créneaux de travail possibles
- Comparaison de deux semaines
- Tableaux par prénom, duplicables
- Export / import JSON pour passer d'un appareil à l'autre
- Sans compte ni serveur : les données restent sur l'appareil

## Technique

- HTML, CSS et JavaScript vanilla (scripts classiques, sans framework ni bundler)
- Android : Apache Cordova (cordova-android 14), données dans IndexedDB
- PC : ouvrir `www/index.html` dans un navigateur, données dans `localStorage`
- En ligne : [flam07.github.io/calendrier-du-temps](https://flam07.github.io/calendrier-du-temps/) (version navigateur, publiée automatiquement depuis `www/`)

## Utilisation

```
npm install
cordova platform add android
cordova build android              # APK de test (debug)
```

APK signé pour la diffusion : `construire-release.ps1` (demande le mot de passe de la clé, qui n'est pas dans ce dépôt).

La spécification complète est dans [SPEC.md](SPEC.md).

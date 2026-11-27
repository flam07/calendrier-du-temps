# SPEC.md : Calendrier du temps

> Limite : Claude Code ne peut pas exécuter l'application sur l'appareil cible. Tout ce qui dépend de l'appareil (conservation des données après fermeture ou redémarrage, comportement tactile, performances, import/export de fichiers sous Android) devra être vérifié sur l'appareil réel.

---

## 1. Vue d'ensemble

Application personnelle qui permet de remplir, pour un enfant, une grille hebdomadaire (lundi à dimanche, 6 h à minuit, créneaux de 30 min) en peignant les cases avec des catégories colorées et légendées. Les cases laissées vides représentent le temps libre. Une fois la grille remplie, l'application met en évidence en pêche hachuré les créneaux libres situés dans une plage horaire jugée efficace pour travailler (réglable). Chaque tableau est nominatif, sauvegardé, modifiable, duplicable, et deux tableaux peuvent être comparés. Un bandeau « Objectifs de la semaine » est mis en relief au-dessus de la grille.

Contexte d'usage : un parent ou l'enfant remplit la grille sur téléphone (Android, APK Cordova) ou sur PC (même code ouvert dans un navigateur). Les données passent d'un appareil à l'autre par export/import d'un fichier JSON.

**Parcours 1 : premier tableau**
1. L'utilisateur ouvre l'app, touche « Nouveau tableau ».
2. Il saisit le prénom de l'enfant et garde le nom proposé « Semaine du 25/11 ».
3. La grille vide s'affiche. Il choisit « Scolaire » dans la palette, glisse le doigt du lundi 8 h à 12 h : les cases se colorent.
4. Il continue avec les autres catégories, puis écrit deux objectifs dans le bandeau.
5. Les cases vides entre 16 h et 19 h apparaissent en pêche hachuré. Il ouvre le bilan : heures par catégorie et liste des créneaux de travail possibles.

**Parcours 2 : mise à jour et comparaison**
1. Trois semaines plus tard, il ouvre la liste, duplique le tableau de l'enfant et ajuste la copie.
2. Il touche « Comparer », choisit l'ancien et le nouveau tableau : un tableau affiche les heures par catégorie dans chacun et l'écart.

---

## 2. Modèle de données

Toutes les données tiennent dans un seul objet JSON.

```json
{
  "version": 1,
  "categories": [
    { "id": "sommeil",  "nom": "Sommeil",                   "couleur": "#34495E", "icone": "🌙" },
    { "id": "scolaire", "nom": "Temps scolaire",            "couleur": "#4A7BD0", "icone": "🏫" },
    { "id": "devoirs",  "nom": "Devoirs",                   "couleur": "#F08A3C", "icone": "📝" }
  ],
  "parametresParDefaut": {
    "zoneEfficace": {
      "lundi":    [{ "debut": "16:00", "fin": "19:00" }],
      "mardi":    [{ "debut": "16:00", "fin": "19:00" }],
      "mercredi": [{ "debut": "16:00", "fin": "19:00" }],
      "jeudi":    [{ "debut": "16:00", "fin": "19:00" }],
      "vendredi": [{ "debut": "16:00", "fin": "19:00" }],
      "samedi":   [{ "debut": "16:00", "fin": "19:00" }],
      "dimanche": [{ "debut": "16:00", "fin": "19:00" }]
    }
  },
  "tableaux": [
    {
      "id": "t_1764110000000",
      "enfant": "Prénom",
      "nom": "Semaine du 25/11",
      "creeLe": "2026-11-25T22:00:00.000Z",
      "modifieLe": "2026-11-25T22:40:00.000Z",
      "objectifs": ["Finir l'exposé d'histoire", "Moins de 1 h d'écran le soir"],
      "zoneEfficace": { "lundi": [{ "debut": "16:00", "fin": "19:00" }] },
      "cases": {
        "lundi": { "06:00": "sommeil", "06:30": "sommeil", "08:00": "scolaire", "08:30": "scolaire" },
        "mardi": {}
      }
    }
  ]
}
```

Règles :
- `cases[jour][heure]` contient l'`id` d'une catégorie. Une case absente vaut « libre ».
- Les heures sont les débuts de créneaux : de "06:00" à "23:30" (36 créneaux par jour).
- `zoneEfficace` d'un tableau est copiée depuis `parametresParDefaut` à sa création, puis modifiable pour ce tableau seul. Une liste vide pour un jour signifie : pas de zone efficace ce jour-là.
- `id` d'un tableau : "t_" + horodatage en millisecondes.
- Liste complète des catégories par défaut : voir section 5.

**Évolution du schéma**
- Le champ `version` est lu au chargement. Une fonction de migration par version (`migrer1vers2`, etc.) transforme les données ancienne version en nouvelle avant usage, puis l'app sauvegarde la version migrée.
- Une case qui référence une catégorie inconnue n'est jamais supprimée : elle s'affiche en gris hachuré, libellé « Catégorie inconnue ».
- Un fichier importé dont la `version` est supérieure à celle de l'app est refusé avec le message : « Ce fichier vient d'une version plus récente de l'application. »

---

## 3. Fonctionnalités

### 3.1 Première version

**F1. Gérer les tableaux (liste)**
- Comportement : la liste affiche les tableaux regroupés par prénom, triés par date de modification décroissante. Actions par tableau : ouvrir, dupliquer, renommer, supprimer.
- Scénario : l'utilisateur appuie sur « Dupliquer » ; une copie « [nom] (copie) » apparaît en tête, avec date de création du jour.
- Règles : suppression soumise à confirmation (« Supprimer définitivement ce tableau ? »). Dupliquer copie cases, objectifs et zone efficace.
- Cas limites : aucun tableau, la liste affiche « Aucun tableau. Créez-en un. » ; prénom ou nom vide refusé.

**F2. Créer un tableau**
- Comportement : saisie du prénom (liste des prénoms déjà utilisés proposée + saisie libre) et du nom (pré-rempli « Semaine du JJ/MM » [par défaut]). Choix : partir d'une grille vide ou d'une copie d'un tableau existant.
- Règles : deux tableaux peuvent porter le même nom ; ils se distinguent par leur date.
- Cas d'erreur : prénom vide, bouton « Créer » désactivé.

**F3. Remplir la grille**
- Comportement : l'utilisateur choisit une catégorie (ou la gomme) dans la palette, puis peint les cases.
  - PC : clic maintenu et glissement ; toutes les cases survolées prennent la catégorie. Un simple clic remplit une case.
  - Téléphone : deux modes, bouton bascule visible en permanence. Mode « Remplir » : le doigt qui glisse peint les cases traversées, la grille ne défile pas. Mode « Défiler » : la grille défile normalement, toucher une case ne la modifie pas. Choisir une catégorie active automatiquement le mode « Remplir ».
- Ajuster une case = la repeindre avec une autre catégorie ou la gommer. Pas de poignée d'étirement : prolonger un bloc revient à glisser la même couleur sur les cases suivantes.
- Bouton « Annuler » : annule le dernier geste complet (du doigt posé au doigt levé), jusqu'à 20 gestes [par défaut].
- Règles : repeindre une case remplace sa catégorie sans confirmation.
- Cas limites : le glissement sort de la grille, le geste s'arrête à la dernière case valide ; glissement diagonal, chaque case traversée est peinte.

**F4. Sauvegarde automatique**
- Comportement : chaque geste terminé, chaque modification d'objectif ou de paramètre déclenche une sauvegarde. Un indicateur discret affiche « Enregistré ».
- Règles : méthode de persistance reprise de l'application musique de David (voir section 4).
- Cas d'erreur : échec d'écriture, message « Sauvegarde impossible. Exportez vos données. » et bouton d'export direct.

**F5. Objectifs de la semaine**
- Comportement : bandeau en tête de grille, mis en relief (fond coloré, police plus grande), jusqu'à 3 objectifs [par défaut], chacun sur une ligne éditable.
- Cas limites : aucun objectif, le bandeau affiche « Touchez pour écrire vos objectifs de la semaine » ; texte limité à 120 caractères par objectif [par défaut].

**F6. Zone efficace (créneaux de travail)**
- Comportement : toute case vide située dans une plage de la zone efficace du jour s'affiche en « zone travail » (pêche hachuré). Une case remplie n'est jamais marquée zone travail.
- Réglage : écran « Plages efficaces » accessible depuis la grille ; pour chaque jour, ajouter, modifier ou supprimer des plages (début et fin au pas de 30 min). Bouton « Appliquer à tous les jours ». Bouton « Utiliser comme réglage par défaut pour les nouveaux tableaux ».
- Valeur initiale : 16 h à 19 h tous les jours (donnée par David).
- Règles : début < fin ; deux plages d'un même jour qui se chevauchent sont fusionnées à l'enregistrement.
- Cas d'erreur : fin ≤ début, message « L'heure de fin doit suivre l'heure de début. »

**F7. Bilan**
- Comportement : pour le tableau ouvert, afficher :
  - le total d'heures par catégorie sur la semaine (au pas de 0,5 h), avec pastille de couleur ;
  - le total d'heures libres ;
  - la liste des créneaux de travail possibles regroupés par jour, en plages continues (ex. « Lundi 16 h 30 à 18 h 00 ») et leur total ;
  - les objectifs.
- Règles : les créneaux consécutifs marqués zone travail sont fusionnés en une seule plage.
- Cas limites : aucun créneau marqué zone travail, afficher « Aucun créneau libre dans les plages efficaces cette semaine. »

**F8. Comparer deux tableaux**
- Comportement : choisir deux tableaux ; afficher un tableau : catégorie | heures A | heures B | écart (+/-), plus les lignes « Libre » et « Créneaux de travail ».
- Règles : par défaut la liste de choix propose les tableaux du même prénom en premier ; tout tableau peut être choisi.
- Cas limites : choisir deux fois le même tableau est refusé.

**F9. Export / import JSON**
- Export : produit un fichier `calendrier-du-temps-AAAA-MM-JJ.json` contenant tout l'objet de données. Sur Android, enregistré dans le dossier Téléchargements (à vérifier sur appareil) ; sur PC, téléchargement navigateur.
- Import : choix d'un fichier ; les tableaux importés sont ajoutés à ceux existants. Si un `id` existe déjà, le tableau importé reçoit un nouvel `id` et son nom est suffixé « (importé) ».
- Cas d'erreur : fichier illisible ou non conforme, message « Fichier non reconnu », aucune donnée modifiée.

### 3.2 Plus tard
- Catégories modifiables (nom, couleur, ajout, suppression).
- Export de la grille en image ou PDF, impression.
- Option « compter le temps d'écran comme disponible » dans la zone efficace.
- Comparaison graphique (barres) entre deux tableaux.

### 3.3 Hors périmètre
Comptes, synchronisation automatique entre appareils, notifications ou rappels, publication sur un store.

---

## 4. Technique

- **Technologies** : HTML, CSS, JavaScript vanilla, sans framework ni étape de build JS. Scripts classiques (pas de modules ES) pour que `index.html` fonctionne ouvert directement depuis le disque sur PC.
- **Cible** : Apache Cordova pour Android (APK installé à la main) ; le même dossier `www/` ouvert dans un navigateur sur PC.
- **Interactions** : Pointer Events (`pointerdown`, `pointermove`, `pointerup`) avec `document.elementFromPoint` pour trouver la case sous le doigt ; `touch-action: none` sur la grille en mode « Remplir » uniquement.

**Arborescence**
```
config.xml
www/
  index.html
  css/style.css
  js/model.js      catégories par défaut, schéma, migrations, validation
  js/storage.js    couche de persistance (lecture, écriture), une seule interface
  js/grid.js       rendu de la grille, peinture, annulation
  js/stats.js      zone efficace, bilan, comparaison
  js/io.js         export et import JSON
  js/app.js        navigation entre écrans, état courant
```

**Conservation des données**
- Sous Cordova : reprendre telle quelle la méthode de persistance de l'application musique de David, qui conserve les données après fermeture de l'app et redémarrage du téléphone. Méthode relevée dans SimpleMusic : IndexedDB du WebView, sans plugin de stockage (base `SimpleMusicDB`). Ici : base `CalendrierDuTempsDB`, table `donnees`, clé `calendrierDuTemps`. Claude Code ne doit pas choisir une autre méthode sans validation.
- Dans le navigateur PC : `localStorage`, clé `calendrierDuTemps` [par défaut].
- `storage.js` détecte l'environnement (`window.cordova` présent ou non) et expose `charger()` et `sauvegarder(donnees)`, identiques pour le reste du code.

**Plugins Cordova**
- Aucun pour la persistance (IndexedDB est intégré au WebView). Plateforme : cordova-android 14, SDK cible 35, comme l'app musique.
- `cordova-plugin-file` pour écrire le fichier d'export sous Android, dans Téléchargements.
- `cordova-plugin-x-socialsharing` : si Android refuse l'écriture dans Téléchargements, l'export passe par le menu Partager (validé par David au lot 6).

---

## 5. Interface

Style général : épuré, fond blanc, titres bleu nuit #1F2A44 [par défaut], police système [par défaut]. Pas de logo.

**Catégories par défaut** (toutes les couleurs [par défaut], sauf : vert pour le temps de loisir, choix de David) :

| id | Nom | Couleur | Icône |
|---|---|---|---|
| sommeil | Sommeil | #34495E | 🌙 |
| scolaire | Temps scolaire | #4A7BD0 | 🏫 |
| devoirs | Devoirs | #F08A3C | 📝 |
| trajet | Trajet | #A7C7E7 | 🚗 |
| repas | Repas | #F5CF3B | 🍽️ |
| hygiene | Hygiène | #4FC1C9 | 🚿 |
| famille | Temps en famille | #EC7FB6 | 👨‍👩‍👧 |
| amis | Temps avec les amis | #8E5CC4 | 👥 |
| activites | Activités sportives ou artistiques | #D4A373 | ⚽ |
| pourSoi | Temps pour soi sans écran | #8FD19E | 📖 |
| ecran | Temps d'écran | #E5484D | 📱 |
| taches | Tâches à la maison | #607D8B | 🧺 |

Zone efficace (zone travail) : fond pêche #FDE3CF, teinte pâle de la couleur Devoirs, avec hachures diagonales fines #F08A3C [par défaut]. Les hachures la distinguent d'une case peinte, même en cas de couleur proche. Case libre hors zone : blanc.

**Écran 1 : Liste des tableaux**
- Contenu : titre « Calendrier du temps », tableaux groupés par prénom (nom, date de modification).
- Actions : Nouveau tableau, Comparer, Exporter, Importer ; par tableau : ouvrir, dupliquer, renommer, supprimer (menu ⋮).
- Navigation : vers Écrans 2, 3, 6.

**Écran 2 : Nouveau tableau**
- Contenu : champ prénom avec suggestions, champ nom, choix « Grille vide » ou « Copier un tableau ».
- Actions : Créer, Annuler. Navigation : vers Écran 3.

**Écran 3 : Grille**
- Contenu, de haut en bas : barre (retour, nom du tableau, indicateur « Enregistré », menu) ; bandeau Objectifs ; grille (colonne des heures + 7 jours, 36 lignes) ; palette.
- Palette : pastilles couleur + icône + nom court ; gomme ; Annuler ; bascule Remplir/Défiler (téléphone seulement).
- Menu : Bilan, Plages efficaces, Renommer.
- Téléphone portrait : la palette est une barre fixe en bas, défilable horizontalement ; les 7 jours tiennent en largeur, en-têtes abrégés (L, M, Me, J, V, S, D) ; hauteur de case 28 px minimum [par défaut]. Paysage : en-têtes complets.
- PC : palette en colonne à droite, comme la légende du modèle papier.

**Écran 4 : Plages efficaces**
- Contenu : un bloc par jour avec ses plages (sélecteurs d'heure au pas de 30 min).
- Actions : ajouter, supprimer une plage ; Appliquer à tous les jours ; Utiliser par défaut ; Enregistrer. Retour vers Écran 3.

**Écran 5 : Bilan**
- Contenu : objectifs, totaux par catégorie (barre horizontale proportionnelle + valeur), heures libres, créneaux de travail par jour.
- Retour vers Écran 3.

**Écran 6 : Comparaison**
- Contenu : deux listes de choix (A, B), tableau comparatif.
- Retour vers Écran 1.

---

## 6. Critères d'acceptation

| # | Test (oui / non) | Où |
|---|---|---|
| 1 | Je crée un tableau « Test » pour un prénom ; il apparaît dans la liste sous ce prénom. | Navigateur PC + téléphone |
| 2 | Clic maintenu et glissement du lundi 8 h à 12 h avec « Scolaire » : les 8 cases sont bleues. | Navigateur PC |
| 3 | En mode Remplir, glisser le doigt sur une colonne peint les cases sans faire défiler la grille. | Téléphone réel |
| 4 | En mode Défiler, glisser le doigt fait défiler la grille sans rien peindre. | Téléphone réel |
| 5 | « Annuler » efface exactement le dernier geste, pas les précédents. | PC + téléphone |
| 6 | Avec la zone 16 h à 19 h, une case vide du mardi 17 h est pêche hachurée ; si je la peins, les hachures disparaissent. | PC |
| 7 | Je modifie la zone du samedi à 10 h à 12 h ; seul le samedi change. | PC |
| 8 | Le bilan affiche « Lundi 16 h 00 à 19 h 00 » quand ces 6 cases sont vides. | PC |
| 9 | Les totaux du bilan + heures libres = 126 h (7 × 18 h). | PC |
| 10 | Les objectifs saisis réapparaissent après fermeture de l'onglet et réouverture. | Navigateur PC |
| 11 | Je remplis des cases, ferme l'app (glissement hors des apps récentes), la rouvre : tout est là. | Téléphone réel |
| 12 | Même test après redémarrage du téléphone : tout est là. | Téléphone réel |
| 13 | Dupliquer puis modifier la copie ne change pas l'original. | PC |
| 14 | La comparaison de deux tableaux affiche un écart correct sur au moins 3 catégories vérifiées à la main. | PC |
| 15 | Un export fait sur le téléphone, importé sur le PC, restitue les mêmes tableaux. | Téléphone réel + PC |
| 16 | Importer un fichier texte quelconque affiche « Fichier non reconnu » et ne modifie rien. | PC |
| 17 | Supprimer un tableau demande confirmation ; « Non » le conserve. | PC |

---

## 7. Ordre de développement

1. **Lot 1 : socle et persistance.** Arborescence, `model.js`, `storage.js` (méthode app musique + localStorage), Écrans 1 et 2 (créer, renommer, dupliquer, supprimer). Tests 1, 13, 17 ; test 11 et 12 sur téléphone avec un tableau vide.
2. **Lot 2 : grille et remplissage souris.** Rendu, palette, peinture au clic-glisser, gomme, annulation, sauvegarde automatique. Tests 2, 5, 10.
3. **Lot 3 : remplissage tactile.** Modes Remplir/Défiler, adaptation portrait/paysage. Tests 3, 4, 5, 11, 12 sur téléphone.
4. **Lot 4 : objectifs et zone efficace.** Bandeau objectifs, Écran 4, affichage de la zone travail. Tests 6, 7, 10.
5. **Lot 5 : bilan et comparaison.** Écrans 5 et 6. Tests 8, 9, 14.
6. **Lot 6 : export/import et APK final.** Tests 15, 16, puis passage complet des tests 1 à 17.

---

## 8. Points restés ambigus

1. Méthode de persistance exacte de l'app musique (technique, plugin) : réglé, IndexedDB sans plugin (voir section 4).
2. Zone efficace identique tous les jours (16 h à 19 h) par défaut : mercredi et week-end méritent peut-être d'autres plages.
3. Le temps d'écran n'entre pas dans la zone efficace (seules les cases vides). Prévu en option plus tard.
4. Le sommeil entre minuit et 6 h n'est pas dans la grille, donc absent des totaux.
5. Ajouts proposés aux catégories du modèle papier : Sommeil et Tâches à la maison. À confirmer.
6. Nombre d'objectifs (3) et longueur (120 caractères).
7. Import : ajout aux données existantes, jamais remplacement. Faut-il aussi une option « remplacer tout » ?
8. Lisibilité de 7 colonnes en portrait sur le téléphone utilisé : à juger sur appareil réel au lot 3.

---

## 9. Instructions pour Claude Code

1. Lis ce SPEC.md en entier.
2. Avant d'écrire du code, liste les points ambigus ou contradictoires que tu relèves (en plus de la section 8).
3. Propose un plan pour le lot en cours et attends ma validation.
4. Développe lot par lot, dans l'ordre de la section 7, sans anticiper le lot suivant.
5. À la fin de chaque lot, donne-moi la liste des tests de la section 6 à réaliser, en précisant pour chacun s'il se fait dans le navigateur ou sur le téléphone.

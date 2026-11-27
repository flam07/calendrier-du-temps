/*
 * model.js : catégories par défaut, schéma des données, migrations, validation
 * et opérations sur les tableaux. Aucune lecture ni écriture ici : voir storage.js.
 */
var Modele = (function () {
    'use strict';

    var VERSION = 1;

    var JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

    // Débuts de créneaux de 30 min, de 06:00 à 23:30 (36 par jour)
    var HEURES = (function () {
        var liste = [];
        for (var h = 6; h < 24; h++) {
            var hh = (h < 10 ? '0' : '') + h;
            liste.push(hh + ':00', hh + ':30');
        }
        return liste;
    })();

    var CATEGORIES_DEFAUT = [
        { id: 'sommeil',   nom: 'Sommeil',                            couleur: '#34495E', icone: '🌙' },
        { id: 'scolaire',  nom: 'Temps scolaire',                     couleur: '#4A7BD0', icone: '🏫' },
        { id: 'devoirs',   nom: 'Devoirs',                            couleur: '#F08A3C', icone: '📝' },
        { id: 'trajet',    nom: 'Trajet',                             couleur: '#A7C7E7', icone: '🚗' },
        { id: 'repas',     nom: 'Repas',                              couleur: '#F5CF3B', icone: '🍽️' },
        { id: 'hygiene',   nom: 'Hygiène',                            couleur: '#4FC1C9', icone: '🚿' },
        { id: 'famille',   nom: 'Temps en famille',                   couleur: '#EC7FB6', icone: '👨‍👩‍👧' },
        { id: 'amis',      nom: 'Temps avec les amis',                couleur: '#8E5CC4', icone: '👥' },
        { id: 'activites', nom: 'Activités sportives ou artistiques', couleur: '#D4A373', icone: '⚽' },
        { id: 'pourSoi',   nom: 'Temps pour soi sans écran',          couleur: '#8FD19E', icone: '📖' },
        { id: 'ecran',     nom: "Temps d'écran",                      couleur: '#E5484D', icone: '📱' },
        { id: 'taches',    nom: 'Tâches à la maison',                 couleur: '#607D8B', icone: '🧺' }
    ];

    function copie(objet) {
        return JSON.parse(JSON.stringify(objet));
    }

    function zoneParDefaut() {
        var zone = {};
        JOURS.forEach(function (jour) { zone[jour] = [{ debut: '16:00', fin: '19:00' }]; });
        return zone;
    }

    function casesVides() {
        var cases = {};
        JOURS.forEach(function (jour) { cases[jour] = {}; });
        return cases;
    }

    function donneesVides() {
        return {
            version: VERSION,
            categories: copie(CATEGORIES_DEFAUT),
            parametresParDefaut: { zoneEfficace: zoneParDefaut() },
            tableaux: []
        };
    }

    /* ---------- Validation et migrations ---------- */

    function estObjet(v) {
        return v !== null && typeof v === 'object' && !Array.isArray(v);
    }

    // Vérifie la structure minimale. Renvoie un message d'erreur, ou null si tout va bien.
    function verifier(donnees) {
        if (!estObjet(donnees)) return 'Données absentes ou illisibles';
        if (typeof donnees.version !== 'number' || donnees.version < 1) return 'Version absente';
        if (donnees.version > VERSION) return 'Ce fichier vient d\'une version plus récente de l\'application.';
        if (donnees.tableaux !== undefined && !Array.isArray(donnees.tableaux)) return 'Liste de tableaux invalide';
        return null;
    }

    // Une fonction par passage de version : MIGRATIONS[1] transforme la v1 en v2, etc.
    var MIGRATIONS = {
        // 1: function migrer1vers2(d) { ...; d.version = 2; }
    };

    // Complète les champs manquants sans jamais supprimer une donnée inconnue
    function completer(donnees) {
        var change = false;
        if (!Array.isArray(donnees.categories)) { donnees.categories = copie(CATEGORIES_DEFAUT); change = true; }
        if (!estObjet(donnees.parametresParDefaut)) { donnees.parametresParDefaut = {}; change = true; }
        if (!estObjet(donnees.parametresParDefaut.zoneEfficace)) {
            donnees.parametresParDefaut.zoneEfficace = zoneParDefaut();
            change = true;
        }
        if (!Array.isArray(donnees.tableaux)) { donnees.tableaux = []; change = true; }
        donnees.tableaux.forEach(function (t) {
            if (!Array.isArray(t.objectifs)) { t.objectifs = []; change = true; }
            if (!estObjet(t.zoneEfficace)) { t.zoneEfficace = {}; change = true; }
            if (!estObjet(t.cases)) { t.cases = {}; change = true; }
        });
        return change;
    }

    // Lève une erreur si les données ne sont pas utilisables.
    // Renvoie { donnees, change } : change vaut true s'il faut réenregistrer.
    function migrer(donnees) {
        var erreur = verifier(donnees);
        if (erreur) throw new Error(erreur);
        var change = false;
        while (donnees.version < VERSION) {
            var etape = MIGRATIONS[donnees.version];
            if (!etape) throw new Error('Migration manquante depuis la version ' + donnees.version);
            etape(donnees);
            change = true;
        }
        if (completer(donnees)) change = true;
        return { donnees: donnees, change: change };
    }

    /* ---------- Tableaux ---------- */

    function maintenant() {
        return new Date().toISOString();
    }

    function nouvelId(donnees) {
        var n = Date.now();
        while (trouver(donnees, 't_' + n)) n++;
        return 't_' + n;
    }

    function trouver(donnees, id) {
        for (var i = 0; i < donnees.tableaux.length; i++) {
            if (donnees.tableaux[i].id === id) return donnees.tableaux[i];
        }
        return null;
    }

    function deuxChiffres(n) {
        return (n < 10 ? '0' : '') + n;
    }

    function nomParDefaut(date) {
        date = date || new Date();
        return 'Semaine du ' + deuxChiffres(date.getDate()) + '/' + deuxChiffres(date.getMonth() + 1);
    }

    // Crée un tableau. Si source est fourni, copie ses cases, objectifs et zone efficace.
    function creerTableau(donnees, enfant, nom, source) {
        enfant = String(enfant || '').trim();
        nom = String(nom || '').trim();
        if (!enfant || !nom) throw new Error('Prénom et nom obligatoires');
        var date = maintenant();
        var tableau = {
            id: nouvelId(donnees),
            enfant: enfant,
            nom: nom,
            creeLe: date,
            modifieLe: date,
            objectifs: source ? copie(source.objectifs || []) : [],
            zoneEfficace: source ? copie(source.zoneEfficace || {}) : copie(donnees.parametresParDefaut.zoneEfficace),
            cases: source ? copie(source.cases || {}) : casesVides()
        };
        donnees.tableaux.push(tableau);
        return tableau;
    }

    // Copie complète (y compris les champs inconnus), nommée « [nom] (copie) »
    function dupliquerTableau(donnees, id) {
        var source = trouver(donnees, id);
        if (!source) throw new Error('Tableau introuvable');
        var tableau = copie(source);
        var date = maintenant();
        tableau.id = nouvelId(donnees);
        tableau.nom = source.nom + ' (copie)';
        tableau.creeLe = date;
        tableau.modifieLe = date;
        donnees.tableaux.push(tableau);
        return tableau;
    }

    function renommerTableau(donnees, id, enfant, nom) {
        var tableau = trouver(donnees, id);
        enfant = String(enfant || '').trim();
        nom = String(nom || '').trim();
        if (!tableau) throw new Error('Tableau introuvable');
        if (!enfant || !nom) throw new Error('Prénom et nom obligatoires');
        tableau.enfant = enfant;
        tableau.nom = nom;
        tableau.modifieLe = maintenant();
        return tableau;
    }

    function supprimerTableau(donnees, id) {
        donnees.tableaux = donnees.tableaux.filter(function (t) { return t.id !== id; });
    }

    function cleEnfant(enfant) {
        return String(enfant || '').trim().toLowerCase();
    }

    // Prénoms déjà utilisés, le plus récent en premier, sans doublon (casse ignorée)
    function prenomsUtilises(donnees) {
        return groupesParEnfant(donnees).map(function (g) { return g.enfant; });
    }

    // [{ enfant, tableaux }] : groupes triés par dernière modification,
    // tableaux triés par date de modification décroissante
    function groupesParEnfant(donnees) {
        var parCle = {};
        var groupes = [];
        donnees.tableaux.slice()
            .sort(function (a, b) { return String(b.modifieLe).localeCompare(String(a.modifieLe)); })
            .forEach(function (t) {
                var cle = cleEnfant(t.enfant);
                if (!parCle[cle]) {
                    parCle[cle] = { enfant: String(t.enfant || '').trim() || 'Sans prénom', tableaux: [] };
                    groupes.push(parCle[cle]);
                }
                parCle[cle].tableaux.push(t);
            });
        return groupes;
    }

    return {
        VERSION: VERSION,
        JOURS: JOURS,
        HEURES: HEURES,
        CATEGORIES_DEFAUT: CATEGORIES_DEFAUT,
        donneesVides: donneesVides,
        verifier: verifier,
        migrer: migrer,
        trouver: trouver,
        nouvelId: nouvelId,
        nomParDefaut: nomParDefaut,
        creerTableau: creerTableau,
        dupliquerTableau: dupliquerTableau,
        renommerTableau: renommerTableau,
        supprimerTableau: supprimerTableau,
        cleEnfant: cleEnfant,
        prenomsUtilises: prenomsUtilises,
        groupesParEnfant: groupesParEnfant
    };
})();

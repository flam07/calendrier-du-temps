/*
 * stats.js : zone efficace (plages, zone travail). Bilan et comparaison : lot 5.
 * Une plage { debut: "16:00", fin: "19:00" } couvre les créneaux de 16:00 à 18:30
 * (l'heure de fin n'est pas comprise).
 */
var Stats = (function () {
    'use strict';

    var MESSAGE_ORDRE = "L'heure de fin doit suivre l'heure de début.";

    // Heures proposées dans les listes : début de 06:00 à 23:30, fin de 06:30 à 24:00
    var HEURES_DEBUT = Modele.HEURES.slice();
    var HEURES_FIN = Modele.HEURES.slice(1).concat(['24:00']);

    function minutes(heure) {
        var m = /^(\d{1,2}):(\d{2})$/.exec(String(heure || ''));
        return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
    }

    function estPlage(p) {
        return p && !isNaN(minutes(p.debut)) && !isNaN(minutes(p.fin));
    }

    function plagesDuJour(tableau, jour) {
        var zone = tableau && tableau.zoneEfficace;
        var liste = zone && Array.isArray(zone[jour]) ? zone[jour] : [];
        return liste.filter(estPlage);
    }

    function estDansZone(tableau, jour, heure) {
        var m = minutes(heure);
        return plagesDuJour(tableau, jour).some(function (p) {
            return m >= minutes(p.debut) && m < minutes(p.fin);
        });
    }

    // Case vide située dans une plage efficace du jour
    function estZoneTravail(tableau, jour, heure) {
        var cases = tableau.cases && tableau.cases[jour];
        if (cases && cases[heure]) return false;
        return estDansZone(tableau, jour, heure);
    }

    // Renvoie un message d'erreur, ou null si la plage est correcte
    function verifierPlage(p) {
        if (!estPlage(p) || minutes(p.fin) <= minutes(p.debut)) return MESSAGE_ORDRE;
        return null;
    }

    // Trie les plages et fusionne celles qui se chevauchent ou se touchent
    function fusionnerPlages(liste) {
        var triees = liste.filter(estPlage)
            .map(function (p) { return { debut: p.debut, fin: p.fin }; })
            .sort(function (a, b) { return minutes(a.debut) - minutes(b.debut); });
        var resultat = [];
        triees.forEach(function (p) {
            var derniere = resultat[resultat.length - 1];
            if (derniere && minutes(p.debut) <= minutes(derniere.fin)) {
                if (minutes(p.fin) > minutes(derniere.fin)) derniere.fin = p.fin;
            } else {
                resultat.push(p);
            }
        });
        return resultat;
    }

    /* ---------- Bilan ---------- */

    function versHeure(m) {
        return (m < 600 ? '0' : '') + Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60);
    }

    // Totaux en nombre de créneaux de 30 min, sur les 36 créneaux x 7 jours de la grille
    function totaux(tableau, categories) {
        var connues = {};
        (categories || []).forEach(function (c) { connues[c.id] = true; });
        var resultat = { parCategorie: {}, inconnue: 0, libre: 0, zoneTravail: 0 };
        Modele.JOURS.forEach(function (jour) {
            var cases = (tableau.cases && tableau.cases[jour]) || {};
            Modele.HEURES.forEach(function (heure) {
                var v = cases[heure];
                if (!v) {
                    resultat.libre++;
                    if (estDansZone(tableau, jour, heure)) resultat.zoneTravail++;
                } else if (connues[v]) {
                    resultat.parCategorie[v] = (resultat.parCategorie[v] || 0) + 1;
                } else {
                    resultat.inconnue++;
                }
            });
        });
        return resultat;
    }

    // Créneaux de travail regroupés en plages continues : [{ jour, plages: [{ debut, fin }] }]
    function creneauxTravail(tableau) {
        var resultat = [];
        Modele.JOURS.forEach(function (jour) {
            var plages = [];
            var enCours = null;
            Modele.HEURES.forEach(function (heure) {
                if (estZoneTravail(tableau, jour, heure)) {
                    var fin = versHeure(minutes(heure) + 30);
                    if (enCours) enCours.fin = fin;
                    else { enCours = { debut: heure, fin: fin }; plages.push(enCours); }
                } else {
                    enCours = null;
                }
            });
            if (plages.length) resultat.push({ jour: jour, plages: plages });
        });
        return resultat;
    }

    // Nombre de créneaux de 30 min écrit « 2 h », « 0 h 30 », « 12 h 30 »
    function duree(creneaux) {
        var m = creneaux * 30;
        return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) : '');
    }

    // Écart B moins A : « +1 h 30 », « -0 h 30 » ou « 0 »
    function ecart(a, b) {
        var d = b - a;
        if (d === 0) return '0';
        return (d > 0 ? '+' : '-') + duree(Math.abs(d));
    }

    // « 16:30 » écrit « 16 h 30 »
    function heureLisible(h) {
        var m = minutes(h);
        return Math.floor(m / 60) + ' h ' + (m % 60 < 10 ? '0' : '') + (m % 60);
    }

    return {
        totaux: totaux,
        creneauxTravail: creneauxTravail,
        duree: duree,
        ecart: ecart,
        heureLisible: heureLisible,
        MESSAGE_ORDRE: MESSAGE_ORDRE,
        HEURES_DEBUT: HEURES_DEBUT,
        HEURES_FIN: HEURES_FIN,
        minutes: minutes,
        plagesDuJour: plagesDuJour,
        estDansZone: estDansZone,
        estZoneTravail: estZoneTravail,
        verifierPlage: verifierPlage,
        fusionnerPlages: fusionnerPlages
    };
})();

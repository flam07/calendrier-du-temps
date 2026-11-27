/*
 * grid.js : rendu de la grille, palette, peinture des cases et annulation.
 * Le reste de l'application est prévenu après chaque geste par Grille.surChangement().
 */
var Grille = (function () {
    'use strict';

    var MAX_ANNULATIONS = 20;
    var JOURS_LONGS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    var JOURS_COURTS = ['L', 'M', 'Me', 'J', 'V', 'S', 'D'];

    // Noms courts pour la palette du téléphone (affichage seulement, les données gardent le nom complet).
    // Seuls les noms trop longs pour deux lignes sont raccourcis.
    var NOMS_COURTS = {
        activites: 'Sport, arts',
        pourSoi: 'Pour soi sans écran'
    };

    var zoneGrille = null;     // élément qui contient les cases
    var zonePalette = null;
    var tableau = null;        // tableau affiché
    var categories = [];
    var parId = {};            // catégories indexées par id
    var outil = null;          // id de catégorie, 'gomme' ou null
    var pile = [];             // gestes annulables : [{ jour, heure, avant, apres }]
    var geste = null;          // geste en cours
    var boutonAnnuler = null;
    var boutonMode = null;
    var options = {};

    // Appareil tactile (téléphone, tablette) : bascule Remplir / Défiler.
    // Sur PC à la souris, pas de bascule : on peint toujours.
    var tactile = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var mode = 'defiler';      // 'remplir' ou 'defiler' (tactile seulement)

    /* ---------- Outils ---------- */

    function el(balise, classe, texte) {
        var noeud = document.createElement(balise);
        if (classe) noeud.className = classe;
        if (texte !== undefined) noeud.textContent = texte;
        return noeud;
    }

    function libelleHeure(heure) {
        return heure.slice(3) === '00' ? parseInt(heure, 10) + ' h' : '';
    }

    function valeurCase(jour, heure) {
        var j = tableau.cases[jour];
        return j && j[heure] ? j[heure] : null;
    }

    function ecrireCase(jour, heure, valeur) {
        if (!tableau.cases[jour] || typeof tableau.cases[jour] !== 'object') tableau.cases[jour] = {};
        if (valeur) tableau.cases[jour][heure] = valeur;
        else delete tableau.cases[jour][heure];
    }

    function elementCase(jour, heure) {
        return zoneGrille.querySelector('.case[data-jour="' + jour + '"][data-heure="' + heure + '"]');
    }

    /* ---------- Rendu ---------- */

    function afficherCase(noeud, valeur) {
        noeud.classList.remove('remplie', 'inconnue', 'zone-travail');
        noeud.style.backgroundColor = '';
        noeud.removeAttribute('title');
        if (!valeur) {
            // Case libre dans une plage efficace : zone travail (pêche hachuré)
            if (Stats.estDansZone(tableau, noeud.getAttribute('data-jour'), noeud.getAttribute('data-heure'))) {
                noeud.classList.add('zone-travail');
                noeud.title = 'Zone travail';
            }
            return;
        }
        var cat = parId[valeur];
        if (cat) {
            noeud.classList.add('remplie');
            noeud.style.backgroundColor = cat.couleur;
            noeud.title = cat.nom;
        } else {
            noeud.classList.add('inconnue');
            noeud.title = 'Catégorie inconnue';
        }
    }

    function rendreGrille() {
        zoneGrille.textContent = '';
        zoneGrille.appendChild(el('div', 'coin'));
        Modele.JOURS.forEach(function (jour, i) {
            var entete = el('div', 'entete-jour');
            entete.appendChild(el('span', 'jour-long', JOURS_LONGS[i]));
            entete.appendChild(el('span', 'jour-court', JOURS_COURTS[i]));
            zoneGrille.appendChild(entete);
        });
        Modele.HEURES.forEach(function (heure) {
            var pleine = heure.slice(3) === '00';
            zoneGrille.appendChild(el('div', 'libelle-heure' + (pleine ? ' pleine' : ''), libelleHeure(heure)));
            Modele.JOURS.forEach(function (jour) {
                var c = el('div', 'case' + (pleine ? ' pleine' : ''));
                c.setAttribute('data-jour', jour);
                c.setAttribute('data-heure', heure);
                afficherCase(c, valeurCase(jour, heure));
                zoneGrille.appendChild(c);
            });
        });
    }

    function rendrePalette() {
        zonePalette.textContent = '';
        boutonMode = null;
        if (tactile) {
            boutonMode = el('button', 'bascule');
            boutonMode.type = 'button';
            boutonMode.addEventListener('click', function () {
                choisirMode(mode === 'remplir' ? 'defiler' : 'remplir');
            });
            zonePalette.appendChild(boutonMode);
        }
        var liste = el('div', 'palette-outils');
        categories.forEach(function (cat) {
            var b = el('button', 'outil');
            b.type = 'button';
            b.setAttribute('data-outil', cat.id);
            // Couleur reprise par l'icône sur téléphone (icône posée sur la pastille)
            b.style.setProperty('--couleur', cat.couleur);
            var pastille = el('span', 'pastille');
            pastille.style.backgroundColor = cat.couleur;
            b.appendChild(pastille);
            b.appendChild(el('span', 'outil-icone', cat.icone || ''));
            b.appendChild(el('span', 'outil-nom', cat.nom));
            // Nom court affiché à la place du nom complet dans la palette du téléphone
            if (NOMS_COURTS[cat.id]) {
                b.classList.add('a-nom-court');
                b.appendChild(el('span', 'outil-nom-court', NOMS_COURTS[cat.id]));
            }
            b.title = cat.nom;
            b.setAttribute('aria-label', cat.nom);
            b.addEventListener('click', function () { choisirOutil(cat.id); });
            liste.appendChild(b);
        });
        var gomme = el('button', 'outil outil-gomme');
        gomme.type = 'button';
        gomme.setAttribute('data-outil', 'gomme');
        gomme.style.setProperty('--couleur', '#fff');
        gomme.appendChild(el('span', 'pastille pastille-gomme'));
        gomme.appendChild(el('span', 'outil-icone', '🧽'));
        gomme.appendChild(el('span', 'outil-nom', 'Gomme'));
        gomme.addEventListener('click', function () { choisirOutil('gomme'); });
        liste.appendChild(gomme);
        zonePalette.appendChild(liste);

        boutonAnnuler = el('button', 'bouton annuler', '↶ Annuler');
        boutonAnnuler.type = 'button';
        boutonAnnuler.addEventListener('click', annuler);
        zonePalette.appendChild(boutonAnnuler);

        // Légende (non cliquable) de la zone travail
        var legende = el('div', 'legende-zone');
        legende.appendChild(el('span', 'echantillon-zone'));
        legende.appendChild(el('span', 'legende-texte', 'Zone travail'));
        zonePalette.appendChild(legende);
        majPalette();
    }

    function majPalette() {
        Array.prototype.forEach.call(zonePalette.querySelectorAll('.outil'), function (b) {
            var actif = b.getAttribute('data-outil') === outil;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-pressed', actif ? 'true' : 'false');
        });
        if (boutonAnnuler) boutonAnnuler.disabled = pile.length === 0;
        if (boutonMode) {
            var remplir = mode === 'remplir';
            boutonMode.textContent = remplir ? '🖌️ Remplir' : '✋ Défiler';
            boutonMode.classList.toggle('remplir', remplir);
            boutonMode.setAttribute('aria-label', remplir
                ? 'Mode Remplir : le doigt peint les cases. Toucher pour passer en Défiler'
                : 'Mode Défiler : la grille défile. Toucher pour passer en Remplir');
        }
        // La grille ne bloque le défilement au doigt qu'en mode Remplir
        zoneGrille.classList.toggle('mode-remplir', tactile && mode === 'remplir');
    }

    function choisirMode(m) {
        if (geste) terminerGeste();
        mode = m;
        majPalette();
    }

    function choisirOutil(id) {
        outil = id;
        // Choisir une catégorie ou la gomme active automatiquement le mode Remplir
        if (tactile) mode = 'remplir';
        majPalette();
    }

    /* ---------- Peinture ---------- */

    function caseSous(x, y) {
        var cible = document.elementFromPoint(x, y);
        if (!cible || !cible.classList || !cible.classList.contains('case')) return null;
        return zoneGrille.contains(cible) ? cible : null;
    }

    function peindre(noeud) {
        var jour = noeud.getAttribute('data-jour');
        var heure = noeud.getAttribute('data-heure');
        var cle = jour + '|' + heure;
        var avant = valeurCase(jour, heure);
        var apres = outil === 'gomme' ? null : outil;
        if (!geste.changements[cle]) {
            geste.changements[cle] = { jour: jour, heure: heure, avant: avant };
            geste.ordre.push(cle);
        }
        geste.changements[cle].apres = apres;
        if (avant !== apres) {
            ecrireCase(jour, heure, apres);
            afficherCase(noeud, apres);
        }
    }

    // Peint toutes les cases traversées entre deux positions (glissement rapide ou diagonal)
    function peindreSegment(x0, y0, x1, y1) {
        var hauteur = (zoneGrille.querySelector('.case') || {}).offsetHeight || 24;
        var pas = Math.max(4, hauteur / 3);
        var distance = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
        var n = Math.max(1, Math.ceil(distance / pas));
        for (var i = 1; i <= n; i++) {
            var c = caseSous(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
            if (c) peindre(c);
        }
    }

    function terminerGeste() {
        if (!geste) return;
        var changements = geste.ordre
            .map(function (cle) { return geste.changements[cle]; })
            .filter(function (ch) { return ch.avant !== ch.apres; });
        geste = null;
        if (changements.length === 0) return;
        pile.push(changements);
        if (pile.length > MAX_ANNULATIONS) pile.shift();
        signalerChangement();
    }

    function signalerChangement() {
        tableau.modifieLe = new Date().toISOString();
        majPalette();
        if (options.surChangement) options.surChangement();
    }

    function annuler() {
        var changements = pile.pop();
        if (!changements) return;
        changements.forEach(function (ch) {
            ecrireCase(ch.jour, ch.heure, ch.avant);
            var noeud = elementCase(ch.jour, ch.heure);
            if (noeud) afficherCase(noeud, ch.avant);
        });
        signalerChangement();
    }

    function nouveauGeste(e) {
        geste = { id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, changements: {}, ordre: [], annule: false };
    }

    function surPointerDown(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        var doigt = e.pointerType === 'touch';
        // Mode Défiler : toucher une case ne la modifie pas, le navigateur fait défiler
        if (doigt && tactile && mode !== 'remplir') return;
        // Un deuxième doigt pendant un geste est ignoré
        if (geste && geste.id !== e.pointerId) { e.preventDefault(); return; }
        if (geste) terminerGeste(); // geste précédent resté ouvert (pointerup perdu)
        var c = caseSous(e.clientX, e.clientY);
        if (!c) return;
        if (!outil) {
            if (options.astuce) options.astuce('Choisissez une catégorie ou la gomme');
            return;
        }
        nouveauGeste(e);
        if (doigt && !tactile) {
            // Écran tactile d'un PC (pas de bascule) : un simple toucher peint une case
            // au moment où le doigt se lève, pour ne pas gêner le défilement.
            geste.toucherSimple = true;
            geste.caseDepart = c;
            return;
        }
        e.preventDefault();
        try { zoneGrille.setPointerCapture(e.pointerId); } catch (err) { /* sans capture, le geste marche quand même */ }
        peindre(c);
    }

    function surPointerMove(e) {
        if (!geste || e.pointerId !== geste.id || geste.toucherSimple) return;
        e.preventDefault();
        peindreSegment(geste.x, geste.y, e.clientX, e.clientY);
        geste.x = e.clientX;
        geste.y = e.clientY;
    }

    function surPointerUp(e) {
        if (!geste || e.pointerId !== geste.id) return;
        if (geste.toucherSimple && caseSous(e.clientX, e.clientY) === geste.caseDepart) {
            peindre(geste.caseDepart);
        }
        terminerGeste();
    }

    function surPointerCancel(e) {
        if (!geste || e.pointerId !== geste.id) return;
        // Pointeur annulé par le navigateur (défilement, appel entrant...) :
        // le geste s'arrête, les cases déjà peintes restent et s'annulent ensemble
        terminerGeste();
    }

    /* ---------- Interface ---------- */

    function init(opts) {
        options = opts || {};
        zoneGrille = options.grille;
        zonePalette = options.palette;
        zoneGrille.addEventListener('pointerdown', surPointerDown);
        zoneGrille.addEventListener('pointermove', surPointerMove);
        zoneGrille.addEventListener('pointerup', surPointerUp);
        zoneGrille.addEventListener('pointercancel', surPointerCancel);
        zoneGrille.addEventListener('lostpointercapture', function (e) {
            if (geste && e.pointerId === geste.id && !geste.toucherSimple) terminerGeste();
        });
        // Empêche le glisser-déposer, et le menu de l'appui long en mode Remplir
        zoneGrille.addEventListener('dragstart', function (e) { e.preventDefault(); });
        zoneGrille.addEventListener('contextmenu', function (e) {
            if (geste || (tactile && mode === 'remplir')) e.preventDefault();
        });
    }

    function ouvrir(t, cats) {
        tableau = t;
        categories = cats || [];
        parId = {};
        categories.forEach(function (c) { parId[c.id] = c; });
        outil = null;
        mode = 'defiler';
        pile = [];
        geste = null;
        rendreGrille();
        rendrePalette();
    }

    // Réaffiche toutes les cases (après un changement de plages efficaces)
    function rafraichir() {
        if (!tableau) return;
        Array.prototype.forEach.call(zoneGrille.querySelectorAll('.case'), function (c) {
            afficherCase(c, valeurCase(c.getAttribute('data-jour'), c.getAttribute('data-heure')));
        });
    }

    function fermer() {
        tableau = null;
        pile = [];
        geste = null;
        outil = null;
    }

    return {
        init: init,
        ouvrir: ouvrir,
        rafraichir: rafraichir,
        fermer: fermer,
        annuler: annuler,
        nbAnnulations: function () { return pile.length; }
    };
})();

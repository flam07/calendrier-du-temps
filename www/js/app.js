/*
 * app.js : navigation entre écrans et état courant.
 */
(function () {
    'use strict';

    var donnees = null;        // objet de données complet
    var tableauOuvert = null;  // id du tableau affiché à l'écran 3
    var sauvegardeBloquee = false;

    /* ---------- Outils ---------- */

    function $(id) { return document.getElementById(id); }

    // Crée un élément ; le texte passe toujours par textContent (pas d'injection HTML)
    function el(balise, attributs, enfants) {
        var noeud = document.createElement(balise);
        Object.keys(attributs || {}).forEach(function (cle) {
            if (cle === 'texte') noeud.textContent = attributs[cle];
            else if (cle === 'classe') noeud.className = attributs[cle];
            else if (cle.indexOf('on') === 0) noeud.addEventListener(cle.slice(2), attributs[cle]);
            else noeud.setAttribute(cle, attributs[cle]);
        });
        (enfants || []).forEach(function (e) { if (e) noeud.appendChild(e); });
        return noeud;
    }

    function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }

    function formaterDate(iso) {
        var d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        return deuxChiffres(d.getDate()) + '/' + deuxChiffres(d.getMonth() + 1) + '/' + d.getFullYear() +
            ' à ' + deuxChiffres(d.getHours()) + ':' + deuxChiffres(d.getMinutes());
    }

    /* ---------- Sauvegarde ---------- */

    var minuteurIndicateur = null;

    function afficherIndicateur(texte) {
        var indicateurs = document.querySelectorAll('.indicateur');
        Array.prototype.forEach.call(indicateurs, function (i) {
            i.textContent = texte;
            i.classList.add('visible');
        });
        clearTimeout(minuteurIndicateur);
        minuteurIndicateur = setTimeout(function () {
            Array.prototype.forEach.call(indicateurs, function (i) { i.classList.remove('visible'); });
        }, 1500);
    }

    function afficherAlerte(message) {
        var alerte = $('alerte');
        alerte.textContent = message;
        alerte.hidden = !message;
    }

    function enregistrer() {
        if (sauvegardeBloquee) return Promise.resolve();
        return Stockage.sauvegarder(donnees).then(function () {
            afficherIndicateur('Enregistré');
            afficherAlerte(''); // la sauvegarde refonctionne : l'ancien message d'échec disparaît
        }).catch(function (err) {
            console.error('Sauvegarde impossible :', err);
            afficherAlerte('Sauvegarde impossible. Exportez vos données.');
            dialogue({
                titre: 'Sauvegarde impossible',
                message: 'Sauvegarde impossible. Exportez vos données.',
                boutons: [
                    { texte: 'Fermer', valeur: false },
                    { texte: 'Exporter mes données', valeur: true, principal: true }
                ]
            }).then(function (r) { if (r.valeur) exporter(); });
        });
    }

    /* ---------- Export / import ---------- */

    function exporter() {
        Echange.exporter(donnees).then(function (r) {
            if (r.ou === 'telechargements') toast('Enregistré dans Téléchargements : ' + r.nom);
            else if (r.ou === 'navigateur') toast('Fichier téléchargé : ' + r.nom);
        }).catch(function (err) {
            console.error('Export impossible :', err);
            dialogue({
                titre: 'Export impossible',
                message: "Le fichier d'export n'a pas pu être créé.",
                boutons: [{ texte: 'OK', valeur: true, principal: true }]
            });
        });
    }

    function messageErreur(titre, message) {
        return dialogue({ titre: titre, message: message, boutons: [{ texte: 'OK', valeur: true, principal: true }] });
    }

    function importer(fichier) {
        Echange.lireFichier(fichier).then(function (texte) {
            var prep = Echange.preparerImport(texte);
            var n = prep.tableaux.length;
            return dialogue({
                titre: 'Importer',
                message: 'Importer ' + n + ' tableau' + (n > 1 ? 'x' : '') + ' ? Ils seront ajoutés à ceux déjà présents.',
                boutons: [
                    { texte: 'Non', valeur: false },
                    { texte: 'Oui', valeur: true, principal: true }
                ]
            }).then(function (r) {
                if (!r.valeur) return;
                var ajoutes = Echange.appliquerImport(donnees, prep);
                rendreListe();
                enregistrer();
                toast(ajoutes + ' tableau' + (ajoutes > 1 ? 'x importés' : ' importé'));
            });
        }).catch(function (err) {
            messageErreur('Import impossible', err && err.message ? err.message : 'Fichier non reconnu');
        });
    }

    /* ---------- Dialogue générique ---------- */

    // options : { titre, message, champs: [{ id, libelle, valeur }], boutons: [{ texte, valeur, principal, danger, exigeChamps }] }
    // Renvoie une promesse : { valeur, champs: { id: texte } }
    function dialogue(options) {
        return new Promise(function (resolve) {
            var voile = $('dialogue');
            var zoneChamps = $('dialogue-champs');
            var zoneBoutons = $('dialogue-boutons');
            $('dialogue-titre').textContent = options.titre || '';
            $('dialogue-message').textContent = options.message || '';
            $('dialogue-message').hidden = !options.message;
            zoneChamps.textContent = '';
            zoneBoutons.textContent = '';

            var champs = (options.champs || []).map(function (c) {
                var input = el('input', { type: 'text', id: 'dlg-' + c.id, maxlength: c.max || 80 });
                input.value = c.valeur || '';
                zoneChamps.appendChild(el('label', { 'for': 'dlg-' + c.id, texte: c.libelle }));
                zoneChamps.appendChild(input);
                return { id: c.id, input: input };
            });

            function valeurs() {
                var v = {};
                champs.forEach(function (c) { v[c.id] = c.input.value.trim(); });
                return v;
            }

            function champsRemplis() {
                return champs.every(function (c) { return c.input.value.trim() !== ''; });
            }

            function fermer(valeur) {
                voile.hidden = true;
                resolve({ valeur: valeur, champs: valeurs() });
            }

            var boutons = (options.boutons || []).map(function (b) {
                var classe = 'bouton' + (b.principal ? ' principal' : '') + (b.danger ? ' danger' : '');
                var bouton = el('button', { type: 'button', classe: classe, texte: b.texte, onclick: function () {
                    if (b.exigeChamps && !champsRemplis()) return;
                    fermer(b.valeur);
                } });
                zoneBoutons.appendChild(bouton);
                return { def: b, bouton: bouton };
            });

            function majBoutons() {
                boutons.forEach(function (b) {
                    if (b.def.exigeChamps) b.bouton.disabled = !champsRemplis();
                });
            }
            champs.forEach(function (c) {
                c.input.addEventListener('input', majBoutons);
                c.input.addEventListener('keydown', function (e) {
                    if (e.key !== 'Enter') return;
                    var principal = boutons.filter(function (b) { return b.def.principal; })[0];
                    if (principal && !principal.bouton.disabled) principal.bouton.click();
                });
            });
            majBoutons();

            voile.hidden = false;
            if (champs.length) champs[0].input.focus();
        });
    }

    /* ---------- Navigation ---------- */

    function afficherEcran(nom) {
        Array.prototype.forEach.call(document.querySelectorAll('.ecran'), function (e) {
            e.classList.toggle('actif', e.id === 'ecran-' + nom);
        });
        fermerMenus();
        window.scrollTo(0, 0);
    }

    /* ---------- Écran 1 : liste ---------- */

    function fermerMenus() {
        Array.prototype.forEach.call(document.querySelectorAll('.menu'), function (m) {
            m.parentNode.removeChild(m);
        });
    }

    function ouvrirMenu(tableau, carte) {
        var dejaOuvert = carte.querySelector('.menu');
        fermerMenus();
        if (dejaOuvert) return;
        var menu = el('div', { classe: 'menu', role: 'menu' }, [
            el('button', { type: 'button', texte: 'Ouvrir', onclick: function () { ouvrirTableau(tableau.id); } }),
            el('button', { type: 'button', texte: 'Dupliquer', onclick: function () { dupliquer(tableau.id); } }),
            el('button', { type: 'button', texte: 'Renommer', onclick: function () { renommer(tableau.id); } }),
            el('button', { type: 'button', classe: 'menu-danger', texte: 'Supprimer', onclick: function () { supprimer(tableau.id); } })
        ]);
        carte.appendChild(menu);
    }

    function rendreListe() {
        var zone = $('liste-tableaux');
        zone.textContent = '';
        var groupes = Modele.groupesParEnfant(donnees);
        if (groupes.length === 0) {
            zone.appendChild(el('p', { classe: 'vide', texte: 'Aucun tableau. Créez-en un.' }));
            return;
        }
        groupes.forEach(function (groupe) {
            var section = el('div', { classe: 'groupe' }, [el('h2', { texte: groupe.enfant })]);
            groupe.tableaux.forEach(function (t) {
                var carte = el('div', { classe: 'tableau' });
                carte.appendChild(el('button', { type: 'button', classe: 'tableau-ouvrir', onclick: function () { ouvrirTableau(t.id); } }, [
                    el('span', { classe: 'tableau-nom', texte: t.nom }),
                    el('span', { classe: 'tableau-date', texte: 'Modifié le ' + formaterDate(t.modifieLe) })
                ]));
                carte.appendChild(el('button', {
                    type: 'button', classe: 'bouton-icone', 'aria-label': 'Actions pour ' + t.nom, texte: '⋮',
                    onclick: function (e) { e.stopPropagation(); ouvrirMenu(t, carte); }
                }));
                section.appendChild(carte);
            });
            zone.appendChild(section);
        });
    }

    function dupliquer(id) {
        fermerMenus();
        Modele.dupliquerTableau(donnees, id);
        rendreListe();
        enregistrer();
    }

    function renommer(id) {
        fermerMenus();
        var t = Modele.trouver(donnees, id);
        if (!t) return;
        dialogue({
            titre: 'Renommer le tableau',
            champs: [
                { id: 'enfant', libelle: "Prénom de l'enfant", valeur: t.enfant, max: 60 },
                { id: 'nom', libelle: 'Nom du tableau', valeur: t.nom }
            ],
            boutons: [
                { texte: 'Annuler', valeur: false },
                { texte: 'Enregistrer', valeur: true, principal: true, exigeChamps: true }
            ]
        }).then(function (r) {
            if (!r.valeur) return;
            Modele.renommerTableau(donnees, id, r.champs.enfant, r.champs.nom);
            rendreListe();
            if (tableauOuvert === id) rendreGrille();
            enregistrer();
        });
    }

    function supprimer(id) {
        fermerMenus();
        var t = Modele.trouver(donnees, id);
        if (!t) return;
        dialogue({
            titre: t.nom,
            message: 'Supprimer définitivement ce tableau ?',
            boutons: [
                { texte: 'Non', valeur: false },
                { texte: 'Oui', valeur: true, danger: true }
            ]
        }).then(function (r) {
            if (!r.valeur) return;
            Modele.supprimerTableau(donnees, id);
            rendreListe();
            enregistrer();
        });
    }

    /* ---------- Écran 2 : nouveau tableau ---------- */

    function majFormulaireNouveau() {
        var enfant = $('champ-enfant').value.trim();
        var nom = $('champ-nom').value.trim();
        var copie = document.querySelector('input[name="depart"]:checked').value === 'copie';
        $('champ-source').disabled = !copie;
        $('btn-creer').disabled = !enfant || !nom || (copie && !$('champ-source').value);
    }

    // Liste des tableaux à copier : ceux du prénom saisi en premier
    function remplirSources() {
        var select = $('champ-source');
        var precedent = select.value;
        var cle = Modele.cleEnfant($('champ-enfant').value);
        var tableaux = donnees.tableaux.slice().sort(function (a, b) {
            var memeA = Modele.cleEnfant(a.enfant) === cle ? 0 : 1;
            var memeB = Modele.cleEnfant(b.enfant) === cle ? 0 : 1;
            if (memeA !== memeB) return memeA - memeB;
            return String(b.modifieLe).localeCompare(String(a.modifieLe));
        });
        select.textContent = '';
        tableaux.forEach(function (t) {
            select.appendChild(el('option', { value: t.id, texte: t.enfant + ' : ' + t.nom + ' (' + formaterDate(t.modifieLe).split(' ')[0] + ')' }));
        });
        if (precedent && Modele.trouver(donnees, precedent)) select.value = precedent;
    }

    function ouvrirNouveau() {
        $('champ-enfant').value = '';
        $('champ-nom').value = Modele.nomParDefaut(new Date());
        document.querySelector('input[name="depart"][value="vide"]').checked = true;
        $('choix-copie').hidden = donnees.tableaux.length === 0;
        $('champ-source').hidden = donnees.tableaux.length === 0;
        $('champ-source').value = '';
        remplirSources();

        var zone = $('suggestions-enfant');
        zone.textContent = '';
        Modele.prenomsUtilises(donnees).forEach(function (prenom) {
            zone.appendChild(el('button', { type: 'button', texte: prenom, onclick: function () {
                $('champ-enfant').value = prenom;
                remplirSources();
                majFormulaireNouveau();
            } }));
        });

        majFormulaireNouveau();
        afficherEcran('nouveau');
        $('champ-enfant').focus();
    }

    function creer(e) {
        e.preventDefault();
        majFormulaireNouveau();
        if ($('btn-creer').disabled) return;
        var copie = document.querySelector('input[name="depart"]:checked').value === 'copie';
        var source = copie ? Modele.trouver(donnees, $('champ-source').value) : null;
        var tableau = Modele.creerTableau(donnees, $('champ-enfant').value, $('champ-nom').value, source);
        rendreListe();
        enregistrer();
        ouvrirTableau(tableau.id);
    }

    /* ---------- Écran 3 : grille ---------- */

    var minuteurToast = null;

    function toast(message) {
        var t = $('toast');
        t.textContent = message;
        t.hidden = false;
        clearTimeout(minuteurToast);
        minuteurToast = setTimeout(function () { t.hidden = true; }, 2000);
    }

    // Met à jour la barre de la grille (titre, prénom)
    function rendreGrille() {
        var t = Modele.trouver(donnees, tableauOuvert);
        if (!t) return;
        $('grille-titre').textContent = t.nom;
        $('grille-enfant').textContent = t.enfant;
    }

    function ouvrirTableau(id) {
        fermerMenus();
        var t = Modele.trouver(donnees, id);
        if (!t) return;
        tableauOuvert = id;
        rendreGrille();
        Grille.ouvrir(t, donnees.categories);
        afficherObjectifs();
        afficherEcran('grille');
        document.querySelector('.grille-defilement').scrollTop = 0;
    }

    function retourListe() {
        enregistrerObjectifs();
        tableauOuvert = null;
        Grille.fermer();
        rendreListe();
        afficherEcran('liste');
    }

    function ouvrirMenuGrille() {
        var barre = $('barre-grille');
        var dejaOuvert = barre.querySelector('.menu');
        fermerMenus();
        if (dejaOuvert) return;
        barre.appendChild(el('div', { classe: 'menu', role: 'menu' }, [
            el('button', { type: 'button', texte: 'Bilan', onclick: ouvrirBilan }),
            el('button', { type: 'button', texte: 'Plages efficaces', onclick: ouvrirPlages }),
            el('button', { type: 'button', texte: 'Renommer', onclick: function () { renommer(tableauOuvert); } })
        ]));
    }

    /* ---------- Bandeau Objectifs ---------- */

    var MAX_OBJECTIFS = 3;
    var minuteurObjectifs = null;

    function champsObjectifs() {
        return Array.prototype.slice.call(document.querySelectorAll('#objectifs-lignes .objectif'));
    }

    function afficherObjectifs() {
        var t = Modele.trouver(donnees, tableauOuvert);
        if (!t) return;
        var objectifs = Array.isArray(t.objectifs) ? t.objectifs : [];
        champsObjectifs().forEach(function (champ, i) { champ.value = objectifs[i] || ''; });
        var aucun = objectifs.slice(0, MAX_OBJECTIFS).every(function (o) { return !String(o || '').trim(); });
        $('objectifs-vide').hidden = !aucun;
        $('objectifs-lignes').hidden = aucun;
    }

    function enregistrerObjectifs() {
        clearTimeout(minuteurObjectifs);
        var t = Modele.trouver(donnees, tableauOuvert);
        if (!t) return;
        var anciens = Array.isArray(t.objectifs) ? t.objectifs : [];
        var saisis = champsObjectifs()
            .map(function (c) { return c.value.trim(); })
            .filter(function (v) { return v !== ''; });
        // Au-delà des 3 lignes affichées, les objectifs éventuels sont conservés tels quels
        var nouveaux = saisis.concat(anciens.slice(MAX_OBJECTIFS));
        if (JSON.stringify(nouveaux) === JSON.stringify(anciens)) return;
        t.objectifs = nouveaux;
        t.modifieLe = new Date().toISOString();
        enregistrer();
    }

    function brancherObjectifs() {
        $('objectifs-vide').addEventListener('click', function () {
            $('objectifs-vide').hidden = true;
            $('objectifs-lignes').hidden = false;
            champsObjectifs()[0].focus();
        });
        var champs = champsObjectifs();
        champs.forEach(function (champ, i) {
            champ.addEventListener('input', function () {
                clearTimeout(minuteurObjectifs);
                minuteurObjectifs = setTimeout(enregistrerObjectifs, 1000);
            });
            champ.addEventListener('change', enregistrerObjectifs);
            champ.addEventListener('keydown', function (e) {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (champs[i + 1]) champs[i + 1].focus();
                else champ.blur();
            });
        });
        // Quand on quitte le bandeau sans rien avoir écrit, le message d'invitation revient
        $('objectifs-lignes').addEventListener('focusout', function () {
            setTimeout(function () {
                if ($('objectifs-lignes').contains(document.activeElement)) return;
                enregistrerObjectifs();
                afficherObjectifs();
            }, 0);
        });
    }

    /* ---------- Écran 4 : plages efficaces ---------- */

    var JOURS_NOMS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    var brouillon = null;        // { jour: [{ debut, fin }] } en cours de modification
    var brouillonModifie = false;

    function libelleHeure(h) {
        var m = Stats.minutes(h);
        return Math.floor(m / 60) + ' h ' + deuxChiffres(m % 60);
    }

    function selectHeure(liste, valeur, surChange) {
        var s = el('select', { onchange: surChange });
        liste.forEach(function (h) { s.appendChild(el('option', { value: h, texte: libelleHeure(h) })); });
        // Valeur hors liste (donnée importée) : ajoutée pour ne pas la perdre
        if (liste.indexOf(valeur) === -1 && !isNaN(Stats.minutes(valeur))) {
            s.appendChild(el('option', { value: valeur, texte: libelleHeure(valeur) }));
        }
        s.value = valeur;
        return s;
    }

    function ajouterHeures(h, n) {
        var m = Math.min(24 * 60, Math.max(6 * 60, Stats.minutes(h) + n));
        return deuxChiffres(Math.floor(m / 60)) + ':' + deuxChiffres(m % 60);
    }

    function nouvellePlage(plages) {
        if (plages.length === 0) return { debut: '16:00', fin: '19:00' };
        var fin = plages[plages.length - 1].fin;
        if (Stats.minutes(fin) >= 23 * 60 + 30) return { debut: '23:00', fin: '24:00' };
        return { debut: fin, fin: ajouterHeures(fin, 60) };
    }

    function marquerModifie() {
        brouillonModifie = true;
    }

    function rendrePlages() {
        var zone = $('liste-plages');
        zone.textContent = '';
        Modele.JOURS.forEach(function (jour, i) {
            var plages = brouillon[jour];
            var bloc = el('div', { classe: 'bloc-jour' }, [el('h2', { texte: JOURS_NOMS[i] })]);
            if (plages.length === 0) bloc.appendChild(el('p', { classe: 'aucune-plage', texte: 'Pas de zone efficace ce jour-là.' }));
            plages.forEach(function (p, k) {
                var erreur = el('p', { classe: 'erreur-plage' });
                function majErreur() {
                    var msg = Stats.verifierPlage(p);
                    erreur.textContent = msg || '';
                    erreur.hidden = !msg;
                }
                var ligne = el('div', { classe: 'ligne-plage' }, [
                    selectHeure(Stats.HEURES_DEBUT, p.debut, function (e) { p.debut = e.target.value; marquerModifie(); majErreur(); }),
                    el('span', { texte: 'à' }),
                    selectHeure(Stats.HEURES_FIN, p.fin, function (e) { p.fin = e.target.value; marquerModifie(); majErreur(); }),
                    el('button', { type: 'button', classe: 'bouton-icone', 'aria-label': 'Supprimer cette plage', texte: '✕', onclick: function () {
                        plages.splice(k, 1);
                        marquerModifie();
                        rendrePlages();
                    } })
                ]);
                bloc.appendChild(ligne);
                bloc.appendChild(erreur);
                majErreur();
            });
            bloc.appendChild(el('div', { classe: 'actions-jour' }, [
                el('button', { type: 'button', classe: 'bouton petit', texte: '+ Ajouter une plage', onclick: function () {
                    plages.push(nouvellePlage(plages));
                    marquerModifie();
                    rendrePlages();
                } }),
                el('button', { type: 'button', classe: 'bouton petit', texte: 'Appliquer à tous les jours', onclick: function () {
                    Modele.JOURS.forEach(function (j) {
                        if (j !== jour) brouillon[j] = plages.map(function (p) { return { debut: p.debut, fin: p.fin }; });
                    });
                    marquerModifie();
                    rendrePlages();
                    toast('Plages du ' + JOURS_NOMS[i].toLowerCase() + ' copiées sur tous les jours');
                } })
            ]));
            zone.appendChild(bloc);
        });
    }

    function ouvrirPlages() {
        fermerMenus();
        var t = Modele.trouver(donnees, tableauOuvert);
        if (!t) return;
        brouillon = {};
        Modele.JOURS.forEach(function (jour) {
            brouillon[jour] = Stats.plagesDuJour(t, jour).map(function (p) { return { debut: p.debut, fin: p.fin }; });
        });
        brouillonModifie = false;
        rendrePlages();
        afficherEcran('plages');
    }

    // Vérifie et fusionne le brouillon. Renvoie la zone prête à enregistrer, ou null en cas d'erreur.
    function brouillonValide() {
        var erreur = Modele.JOURS.some(function (jour) {
            return brouillon[jour].some(function (p) { return Stats.verifierPlage(p); });
        });
        if (erreur) {
            toast(Stats.MESSAGE_ORDRE);
            var premier = document.querySelector('.erreur-plage:not([hidden])');
            if (premier) premier.scrollIntoView({ block: 'center' });
            return null;
        }
        var zone = {};
        Modele.JOURS.forEach(function (jour) { zone[jour] = Stats.fusionnerPlages(brouillon[jour]); });
        return zone;
    }

    function appliquerAuTableau(zone) {
        var t = Modele.trouver(donnees, tableauOuvert);
        if (!t) return;
        var nouvelle = (t.zoneEfficace && typeof t.zoneEfficace === 'object') ? t.zoneEfficace : {};
        Modele.JOURS.forEach(function (jour) { nouvelle[jour] = zone[jour]; });
        t.zoneEfficace = nouvelle;
        t.modifieLe = new Date().toISOString();
    }

    function enregistrerPlages() {
        var zone = brouillonValide();
        if (!zone) return;
        appliquerAuTableau(zone);
        enregistrer();
        brouillonModifie = false;
        Grille.rafraichir();
        afficherEcran('grille');
    }

    function plagesParDefaut() {
        var zone = brouillonValide();
        if (!zone) return;
        appliquerAuTableau(zone);
        donnees.parametresParDefaut.zoneEfficace = JSON.parse(JSON.stringify(zone));
        enregistrer();
        Modele.JOURS.forEach(function (jour) { brouillon[jour] = zone[jour].map(function (p) { return { debut: p.debut, fin: p.fin }; }); });
        brouillonModifie = false;
        rendrePlages();
        Grille.rafraichir();
        toast('Réglage par défaut enregistré pour les nouveaux tableaux');
    }

    function quitterPlages() {
        if (!brouillonModifie) { afficherEcran('grille'); return; }
        dialogue({
            titre: 'Plages efficaces',
            message: 'Abandonner les modifications ?',
            boutons: [
                { texte: 'Non', valeur: false },
                { texte: 'Oui', valeur: true, principal: true }
            ]
        }).then(function (r) {
            if (!r.valeur) return;
            brouillonModifie = false;
            afficherEcran('grille');
        });
    }

    /* ---------- Écran 5 : bilan ---------- */

    function libelleTableau(t) {
        return t.enfant + ' : ' + t.nom + ' (' + formaterDate(t.modifieLe).split(' ')[0] + ')';
    }

    function categorieParId(id) {
        for (var i = 0; i < donnees.categories.length; i++) {
            if (donnees.categories[i].id === id) return donnees.categories[i];
        }
        return null;
    }

    function ligneTotal(nom, creneaux, max, classePastille, couleur) {
        var pastille = el('span', { classe: 'pastille ' + (classePastille || '') });
        if (couleur) pastille.style.backgroundColor = couleur;
        var barre = el('span', { classe: 'barre-remplie' });
        barre.style.width = (max ? Math.min(100, Math.round(creneaux / max * 100)) : 0) + '%';
        if (couleur) barre.style.backgroundColor = couleur;
        else if (classePastille) barre.classList.add(classePastille);
        return el('div', { classe: 'ligne-total' }, [
            pastille,
            el('span', { classe: 'total-nom', texte: nom }),
            el('span', { classe: 'total-barre' }, [barre]),
            el('span', { classe: 'total-valeur', texte: Stats.duree(creneaux) })
        ]);
    }

    function ouvrirBilan() {
        fermerMenus();
        var t = Modele.trouver(donnees, tableauOuvert);
        if (!t) return;
        enregistrerObjectifs();
        $('bilan-sous-titre').textContent = t.nom;
        var zone = $('bilan-contenu');
        zone.textContent = '';

        // Objectifs
        zone.appendChild(el('h2', { classe: 'titre-section', texte: '🎯 Objectifs' }));
        var objectifs = (t.objectifs || []).filter(function (o) { return String(o || '').trim(); });
        if (objectifs.length) {
            zone.appendChild(el('ul', { classe: 'liste-objectifs' }, objectifs.map(function (o) {
                return el('li', { texte: o });
            })));
        } else {
            zone.appendChild(el('p', { classe: 'vide-section', texte: 'Aucun objectif cette semaine.' }));
        }

        // Totaux par catégorie, dans l'ordre de la palette
        var tot = Stats.totaux(t, donnees.categories);
        var lignes = [];
        donnees.categories.forEach(function (c) {
            var n = tot.parCategorie[c.id] || 0;
            if (n > 0) lignes.push({ nom: c.nom, n: n, couleur: c.couleur });
        });
        if (tot.inconnue > 0) lignes.push({ nom: 'Catégorie inconnue', n: tot.inconnue, classe: 'pastille-inconnue' });
        // La catégorie la plus longue a la barre pleine ; la barre du temps libre est plafonnée
        var max = Math.max.apply(null, lignes.map(function (l) { return l.n; }).concat([1]));
        zone.appendChild(el('h2', { classe: 'titre-section', texte: 'Temps par catégorie sur la semaine' }));
        if (lignes.length === 0) zone.appendChild(el('p', { classe: 'vide-section', texte: 'Aucune case remplie.' }));
        lignes.forEach(function (l) { zone.appendChild(ligneTotal(l.nom, l.n, max, l.classe, l.couleur)); });
        var libre = ligneTotal('Temps libre', tot.libre, max, 'pastille-libre');
        libre.classList.add('ligne-libre');
        zone.appendChild(libre);

        // Créneaux de travail possibles
        zone.appendChild(el('h2', { classe: 'titre-section', texte: 'Créneaux de travail possibles' }));
        var creneaux = Stats.creneauxTravail(t);
        if (creneaux.length === 0) {
            zone.appendChild(el('p', { classe: 'vide-section', texte: 'Aucun créneau libre dans les plages efficaces cette semaine.' }));
        } else {
            creneaux.forEach(function (c) {
                var nomJour = JOURS_NOMS[Modele.JOURS.indexOf(c.jour)];
                c.plages.forEach(function (p) {
                    zone.appendChild(el('p', { classe: 'ligne-creneau', texte: nomJour + ' ' + Stats.heureLisible(p.debut) + ' à ' + Stats.heureLisible(p.fin) }));
                });
            });
            zone.appendChild(el('p', { classe: 'total-creneaux', texte: 'Total : ' + Stats.duree(tot.zoneTravail) }));
        }

        afficherEcran('bilan');
    }

    /* ---------- Écran 6 : comparaison ---------- */

    function parModification(a, b) {
        return String(b.modifieLe).localeCompare(String(a.modifieLe));
    }

    function remplirChoixB(idA, idB) {
        var a = Modele.trouver(donnees, idA);
        var cle = a ? Modele.cleEnfant(a.enfant) : '';
        var liste = donnees.tableaux.slice().sort(function (x, y) {
            var mx = Modele.cleEnfant(x.enfant) === cle ? 0 : 1;
            var my = Modele.cleEnfant(y.enfant) === cle ? 0 : 1;
            return mx !== my ? mx - my : parModification(x, y);
        });
        var select = $('comparer-b');
        select.textContent = '';
        liste.forEach(function (t) { select.appendChild(el('option', { value: t.id, texte: libelleTableau(t) })); });
        if (!idB || !Modele.trouver(donnees, idB)) {
            var autre = liste.filter(function (t) { return t.id !== idA; })[0];
            idB = autre ? autre.id : '';
        }
        select.value = idB;
    }

    function rendreComparaison() {
        var a = Modele.trouver(donnees, $('comparer-a').value);
        var b = Modele.trouver(donnees, $('comparer-b').value);
        var zone = $('comparer-resultat');
        var erreur = $('comparer-erreur');
        zone.textContent = '';
        if (!a || !b) return;
        if (a.id === b.id) {
            erreur.textContent = 'Choisissez deux tableaux différents.';
            erreur.hidden = false;
            return;
        }
        erreur.hidden = true;
        var ta = Stats.totaux(a, donnees.categories);
        var tb = Stats.totaux(b, donnees.categories);

        var lignes = [];
        donnees.categories.forEach(function (c) {
            var na = ta.parCategorie[c.id] || 0;
            var nb = tb.parCategorie[c.id] || 0;
            if (na || nb) lignes.push({ nom: c.nom, couleur: c.couleur, a: na, b: nb });
        });
        if (ta.inconnue || tb.inconnue) lignes.push({ nom: 'Catégorie inconnue', classe: 'pastille-inconnue', a: ta.inconnue, b: tb.inconnue });
        lignes.push({ nom: 'Libre', classe: 'pastille-libre', a: ta.libre, b: tb.libre, separation: true });
        lignes.push({ nom: 'Créneaux de travail', classe: 'echantillon-zone', a: ta.zoneTravail, b: tb.zoneTravail });

        var corps = el('tbody');
        lignes.forEach(function (l) {
            var pastille = el('span', { classe: 'pastille ' + (l.classe || '') });
            if (l.couleur) pastille.style.backgroundColor = l.couleur;
            corps.appendChild(el('tr', { classe: l.separation ? 'separation' : '' }, [
                el('td', { classe: 'col-nom' }, [pastille, el('span', { texte: l.nom })]),
                el('td', { classe: 'col-heures', texte: Stats.duree(l.a) }),
                el('td', { classe: 'col-heures', texte: Stats.duree(l.b) }),
                el('td', { classe: 'col-ecart', texte: Stats.ecart(l.a, l.b) })
            ]));
        });
        zone.appendChild(el('table', { classe: 'comparaison' }, [
            el('thead', {}, [el('tr', {}, [
                el('th', { texte: 'Catégorie' }),
                el('th', { texte: 'A' }),
                el('th', { texte: 'B' }),
                el('th', { texte: 'Écart' })
            ])]),
            corps
        ]));
        zone.appendChild(el('p', { classe: 'aide', texte: 'Écart = B moins A. A : ' + libelleTableau(a) + '. B : ' + libelleTableau(b) + '.' }));
    }

    function ouvrirComparaison() {
        if (donnees.tableaux.length < 2) {
            toast('Il faut au moins deux tableaux pour comparer.');
            return;
        }
        var liste = donnees.tableaux.slice().sort(parModification);
        var selectA = $('comparer-a');
        selectA.textContent = '';
        liste.forEach(function (t) { selectA.appendChild(el('option', { value: t.id, texte: libelleTableau(t) })); });
        selectA.value = liste[0].id;
        remplirChoixB(liste[0].id, null);
        rendreComparaison();
        afficherEcran('comparer');
    }

    /* ---------- Démarrage ---------- */

    function brancherEvenements() {
        $('btn-nouveau').addEventListener('click', ouvrirNouveau);
        $('btn-nouveau-retour').addEventListener('click', function () { afficherEcran('liste'); });
        $('btn-nouveau-annuler').addEventListener('click', function () { afficherEcran('liste'); });
        $('form-nouveau').addEventListener('submit', creer);
        $('champ-enfant').addEventListener('input', function () { remplirSources(); majFormulaireNouveau(); });
        $('champ-nom').addEventListener('input', majFormulaireNouveau);
        $('champ-source').addEventListener('change', majFormulaireNouveau);
        Array.prototype.forEach.call(document.querySelectorAll('input[name="depart"]'), function (r) {
            r.addEventListener('change', majFormulaireNouveau);
        });
        $('btn-grille-retour').addEventListener('click', retourListe);
        $('btn-grille-menu').addEventListener('click', function (e) { e.stopPropagation(); ouvrirMenuGrille(); });
        brancherObjectifs();
        $('btn-bilan-retour').addEventListener('click', function () { afficherEcran('grille'); });
        $('btn-comparer').addEventListener('click', ouvrirComparaison);
        $('btn-exporter').addEventListener('click', exporter);
        // Sous Android, pas de filtre : le type .json est mal reconnu et griserait le fichier
        if (!window.cordova) $('champ-import').setAttribute('accept', '.json,application/json');
        $('btn-importer').addEventListener('click', function () { $('champ-import').click(); });
        $('champ-import').addEventListener('change', function (e) {
            var fichier = e.target.files && e.target.files[0];
            e.target.value = '';
            if (fichier) importer(fichier);
        });
        $('btn-comparer-retour').addEventListener('click', function () { afficherEcran('liste'); });
        $('comparer-a').addEventListener('change', function () {
            remplirChoixB($('comparer-a').value, $('comparer-b').value);
            rendreComparaison();
        });
        $('comparer-b').addEventListener('change', rendreComparaison);
        $('btn-plages-retour').addEventListener('click', quitterPlages);
        $('btn-plages-enregistrer').addEventListener('click', enregistrerPlages);
        $('btn-plages-defaut').addEventListener('click', plagesParDefaut);
        Grille.init({
            grille: $('grille'),
            palette: $('palette'),
            surChangement: enregistrer,
            astuce: toast
        });
        document.addEventListener('click', function (e) {
            if (!e.target.closest('.menu')) fermerMenus();
        });
        // Bouton retour Android : revient à la liste au lieu de quitter l'app
        document.addEventListener('backbutton', function (e) {
            if (!$('dialogue').hidden) return;
            if ($('ecran-plages').classList.contains('actif')) {
                e.preventDefault();
                quitterPlages();
            } else if ($('ecran-bilan').classList.contains('actif')) {
                e.preventDefault();
                afficherEcran('grille');
            } else if ($('ecran-comparer').classList.contains('actif')) {
                e.preventDefault();
                afficherEcran('liste');
            } else if (!$('ecran-liste').classList.contains('actif')) {
                e.preventDefault();
                retourListe();
            } else if (navigator.app && navigator.app.exitApp) {
                navigator.app.exitApp();
            }
        }, false);
    }

    // Version en ligne seulement : service worker pour l'appli web installable (pas dans l'APK ni en file://)
    function enregistrerServiceWorker() {
        if (window.cordova || !('serviceWorker' in navigator)) return;
        var local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        if (location.protocol !== 'https:' && !local) return;
        navigator.serviceWorker.register('sw.js').catch(function (err) {
            console.warn('Service worker non enregistré :', err);
        });
    }

    function demarrer() {
        enregistrerServiceWorker();
        brancherEvenements();
        Stockage.charger().then(function (brut) {
            if (brut === null) {
                donnees = Modele.donneesVides();
                rendreListe();
                return enregistrer();
            }
            var resultat = Modele.migrer(brut);
            donnees = resultat.donnees;
            rendreListe();
            if (resultat.change) return enregistrer();
        }).catch(function (err) {
            // Données présentes mais illisibles : on ne les écrase surtout pas
            console.error('Chargement impossible :', err);
            sauvegardeBloquee = true;
            donnees = Modele.donneesVides();
            rendreListe();
            afficherAlerte('Impossible de lire les données enregistrées (' + err.message +
                '). Rien ne sera enregistré tant que ce problème n\'est pas réglé.');
        });
    }

    if (window.cordova) document.addEventListener('deviceready', demarrer, false);
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
    else demarrer();
})();

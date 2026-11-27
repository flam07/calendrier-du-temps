/*
 * io.js : export et import JSON (transfert entre appareils).
 *  - Export PC : téléchargement par le navigateur.
 *  - Export Android : dossier Téléchargements (cordova-plugin-file) ; si Android refuse,
 *    menu Partager (cordova-plugin-x-socialsharing).
 *  - Import : ajout aux tableaux existants, jamais de remplacement.
 */
var Echange = (function () {
    'use strict';

    var NON_RECONNU = 'Fichier non reconnu';

    function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }

    function baseNomFichier() {
        var d = new Date();
        return 'calendrier-du-temps-' + d.getFullYear() + '-' + deuxChiffres(d.getMonth() + 1) + '-' + deuxChiffres(d.getDate());
    }

    function texteExport(donnees) {
        return JSON.stringify(donnees, null, 2);
    }

    /* ---------- Export navigateur ---------- */

    function exporterNavigateur(texte, nom) {
        var blob = new Blob([texte], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var lien = document.createElement('a');
        lien.href = url;
        lien.download = nom;
        document.body.appendChild(lien);
        lien.click();
        document.body.removeChild(lien);
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        return Promise.resolve({ ou: 'navigateur', nom: nom });
    }

    /* ---------- Export Android ---------- */

    function dossier(url) {
        return new Promise(function (resolve, reject) {
            window.resolveLocalFileSystemURL(url, resolve, reject);
        });
    }

    // Crée un fichier qui n'existe pas encore : nom.json, puis nom-2.json, nom-3.json...
    function creerFichierLibre(rep, base, n) {
        var nom = base + (n > 1 ? '-' + n : '') + '.json';
        return new Promise(function (resolve, reject) {
            rep.getFile(nom, { create: true, exclusive: true }, resolve, function (err) {
                if (n < 50) creerFichierLibre(rep, base, n + 1).then(resolve, reject);
                else reject(err);
            });
        });
    }

    function ecrire(fichier, texte) {
        return new Promise(function (resolve, reject) {
            fichier.createWriter(function (writer) {
                writer.onwriteend = function () { resolve(fichier); };
                writer.onerror = function () { reject(writer.error || new Error('Écriture impossible')); };
                writer.write(new Blob([texte], { type: 'application/json' }));
            }, reject);
        });
    }

    function exporterTelechargements(texte, base) {
        if (!window.resolveLocalFileSystemURL || !window.cordova.file || !window.cordova.file.externalRootDirectory) {
            return Promise.reject(new Error('Dossier Téléchargements indisponible'));
        }
        return dossier(window.cordova.file.externalRootDirectory + 'Download/')
            .then(function (rep) { return creerFichierLibre(rep, base, 1); })
            .then(function (fichier) {
                return ecrire(fichier, texte).catch(function (err) {
                    // Fichier créé mais vide : on le retire pour ne pas laisser un fichier abîmé
                    fichier.remove(function () {}, function () {});
                    throw err;
                });
            })
            .then(function (fichier) { return { ou: 'telechargements', nom: fichier.name }; });
    }

    function exporterPartage(texte, base) {
        if (!window.plugins || !window.plugins.socialsharing || !window.cordova.file) {
            return Promise.reject(new Error('Partage indisponible'));
        }
        var nom = base + '.json';
        return dossier(window.cordova.file.cacheDirectory)
            .then(function (rep) {
                return new Promise(function (resolve, reject) {
                    rep.getFile(nom, { create: true }, resolve, reject);
                });
            })
            .then(function (fichier) { return ecrire(fichier, texte); })
            .then(function (fichier) {
                return new Promise(function (resolve, reject) {
                    window.plugins.socialsharing.shareWithOptions({
                        files: [fichier.nativeURL],
                        subject: nom,
                        chooserTitle: 'Exporter les données'
                    }, function (r) {
                        resolve({ ou: 'partage', nom: nom, termine: !!(r && r.completed) });
                    }, function (err) { reject(new Error(String(err))); });
                });
            });
    }

    // Renvoie une promesse : { ou: 'navigateur' | 'telechargements' | 'partage', nom }
    function exporter(donnees) {
        var texte = texteExport(donnees);
        var base = baseNomFichier();
        if (!window.cordova) return exporterNavigateur(texte, base + '.json');
        return exporterTelechargements(texte, base).catch(function (err) {
            console.warn('Téléchargements refusé, passage au menu Partager :', err);
            return exporterPartage(texte, base);
        });
    }

    /* ---------- Import ---------- */

    function lireFichier(fichier) {
        return new Promise(function (resolve, reject) {
            var lecteur = new FileReader();
            lecteur.onload = function () { resolve(String(lecteur.result)); };
            lecteur.onerror = function () { reject(new Error(NON_RECONNU)); };
            lecteur.readAsText(fichier);
        });
    }

    function estObjet(v) {
        return v !== null && typeof v === 'object' && !Array.isArray(v);
    }

    function tableauValide(t) {
        return estObjet(t) &&
            typeof t.id === 'string' && t.id !== '' &&
            typeof t.enfant === 'string' && t.enfant.trim() !== '' &&
            typeof t.nom === 'string' && t.nom.trim() !== '' &&
            estObjet(t.cases);
    }

    // Lit et vérifie le texte d'un fichier. Ne modifie rien.
    // Renvoie { tableaux, categories } ou lève une erreur dont le message est à afficher.
    function preparerImport(texte) {
        var brut;
        try { brut = JSON.parse(texte); } catch (e) { throw new Error(NON_RECONNU); }
        if (!estObjet(brut) || !Array.isArray(brut.tableaux)) throw new Error(NON_RECONNU);
        if (typeof brut.version === 'number' && brut.version > Modele.VERSION) {
            throw new Error("Ce fichier vient d'une version plus récente de l'application.");
        }
        var migre;
        try { migre = Modele.migrer(brut).donnees; } catch (e) { throw new Error(NON_RECONNU); }
        if (!migre.tableaux.every(tableauValide)) throw new Error(NON_RECONNU);
        if (migre.tableaux.length === 0) throw new Error('Ce fichier ne contient aucun tableau.');
        return {
            tableaux: migre.tableaux,
            categories: Array.isArray(migre.categories) ? migre.categories : []
        };
    }

    // Ajoute les tableaux préparés aux données. Renvoie le nombre de tableaux ajoutés.
    function appliquerImport(donnees, prep) {
        prep.tableaux.forEach(function (t) {
            var copie = JSON.parse(JSON.stringify(t));
            if (Modele.trouver(donnees, copie.id)) {
                copie.id = Modele.nouvelId(donnees);
                copie.nom = copie.nom + ' (importé)';
            }
            donnees.tableaux.push(copie);
        });
        // Catégories inconnues de cet appareil : ajoutées pour que les cases gardent leur couleur
        prep.categories.forEach(function (c) {
            if (!estObjet(c) || typeof c.id !== 'string') return;
            var existe = donnees.categories.some(function (d) { return d.id === c.id; });
            if (!existe) donnees.categories.push(JSON.parse(JSON.stringify(c)));
        });
        return prep.tableaux.length;
    }

    return {
        exporter: exporter,
        lireFichier: lireFichier,
        preparerImport: preparerImport,
        appliquerImport: appliquerImport
    };
})();

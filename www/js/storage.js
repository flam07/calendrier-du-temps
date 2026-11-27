/*
 * storage.js : seule couche de persistance de l'application.
 *  - Sous Cordova (window.cordova présent) : IndexedDB du WebView, sans plugin,
 *    comme l'application musique (SimpleMusicDB).
 *  - Dans le navigateur PC : localStorage.
 * Interface identique partout : charger() et sauvegarder(donnees) renvoient une promesse.
 * Ne jamais changer la méthode de sauvegarde sans validation de David.
 */
var Stockage = (function () {
    'use strict';

    var CLE = 'calendrierDuTemps';
    var BASE = 'CalendrierDuTempsDB';
    var TABLE = 'donnees';

    function estCordova() {
        return !!window.cordova;
    }

    /* ---------- IndexedDB (Cordova) ---------- */

    var basePromise = null;

    function ouvrirBase() {
        if (basePromise) return basePromise;
        basePromise = new Promise(function (resolve, reject) {
            var requete = indexedDB.open(BASE, 1);
            requete.onupgradeneeded = function () {
                var db = requete.result;
                if (!db.objectStoreNames.contains(TABLE)) db.createObjectStore(TABLE);
            };
            requete.onsuccess = function () { resolve(requete.result); };
            requete.onerror = function () { reject(requete.error); };
        });
        basePromise.catch(function () { basePromise = null; });
        return basePromise;
    }

    function chargerIndexedDB() {
        return ouvrirBase().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction([TABLE], 'readonly');
                var requete = tx.objectStore(TABLE).get(CLE);
                tx.oncomplete = function () { resolve(requete.result === undefined ? null : requete.result); };
                tx.onerror = function () { reject(tx.error); };
                tx.onabort = function () { reject(tx.error || new Error('Lecture annulée')); };
            });
        });
    }

    function sauvegarderIndexedDB(donnees) {
        return ouvrirBase().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction([TABLE], 'readwrite');
                // Copie JSON : on enregistre exactement ce qui serait exporté
                tx.objectStore(TABLE).put(JSON.parse(JSON.stringify(donnees)), CLE);
                tx.oncomplete = function () { resolve(); };
                tx.onerror = function () { reject(tx.error); };
                tx.onabort = function () { reject(tx.error || new Error('Écriture annulée')); };
            });
        });
    }

    /* ---------- localStorage (navigateur) ---------- */

    function chargerLocal() {
        return new Promise(function (resolve) {
            var texte = window.localStorage.getItem(CLE);
            // JSON.parse lève une erreur si le texte est abîmé : la promesse est alors rejetée
            resolve(texte === null ? null : JSON.parse(texte));
        });
    }

    function sauvegarderLocal(donnees) {
        return new Promise(function (resolve) {
            window.localStorage.setItem(CLE, JSON.stringify(donnees));
            resolve();
        });
    }

    /* ---------- Interface ---------- */

    // Renvoie les données brutes enregistrées, ou null si rien n'a encore été enregistré
    function charger() {
        return estCordova() ? chargerIndexedDB() : chargerLocal();
    }

    // Les écritures sont mises en file pour qu'elles se terminent dans l'ordre
    var file = Promise.resolve();

    function sauvegarder(donnees) {
        var instantane = JSON.stringify(donnees);
        var resultat = file.then(function () {
            var copie = JSON.parse(instantane);
            return estCordova() ? sauvegarderIndexedDB(copie) : sauvegarderLocal(copie);
        });
        file = resultat.catch(function () {});
        return resultat;
    }

    return {
        charger: charger,
        sauvegarder: sauvegarder,
        methode: function () { return estCordova() ? 'IndexedDB' : 'localStorage'; }
    };
})();

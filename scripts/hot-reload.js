#!/usr/bin/env node
/**
 * Rechargement à chaud : surveille les fichiers JS/TS du projet et demande
 * au serveur de dev Metro de recharger l'app sur le téléphone (endpoint
 * /reload - le même que la touche « r »).
 *
 * Usage : npm run hot     (Metro doit tourner : npm start)
 */
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const IGNORED = /(node_modules|android|ios|\.git|\.bundle|vendor|build)/;
const EXT = /\.(tsx?|jsx?|json)$/;

let timer = null;
function requestReload() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const req = http.get('http://localhost:8081/reload', res => {
      res.resume();
      console.log(`[hot] rechargement demandé (${new Date().toLocaleTimeString()})`);
    });
    req.on('error', () => {
      console.log('[hot] Metro injoignable - lance « npm start » d’abord.');
    });
  }, 250);
}

fs.watch(ROOT, { recursive: true }, (_event, file) => {
  if (!file || IGNORED.test(file) || !EXT.test(file)) return;
  requestReload();
});

console.log('[hot] surveillance active - sauvegarde un fichier pour recharger l’app.');

#!/usr/bin/env node
// El mismo grabador del video del celular (cuadro a cuadro, en paralelo, sin sonido), apuntando a esta carpeta.
process.env.VIDEO_DIR = __dirname;
require('../celular/render.js');

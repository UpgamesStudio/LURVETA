'use strict';
// Lo que nunca se publica, venga del pedido o de la IA. Reglas simples y a la vista: es la primera barrera, no la única.
const plano = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ENTIDADES = /\b(bancolombia|nequi|daviplata|davivienda|bbva|banco de bogota|banco popular|banco agrario|scotiabank|colpatria|itau|nubank|nu colombia|lulo bank|rappipay|mercado ?pago|paypal|visa|mastercard|western union|efecty|baloto|binance|dian|registraduria|simit|runt|colpensiones|fiscalia|policia nacional|migracion colombia|whatsapp|facebook|instagram|google|gmail|netflix|apple|icloud|microsoft|banco|bank)\b/;
const PIDE = /(ingres|pid(a|e|en|an)\b|escrib|digit|coloc|pon(ga|er|e)?\b|confirm|verific|valid|actualiz|envi|mand|dame|deja|comparte|entr(a|e)\b)[^.!?\n]{0,60}\b(clave|contrasena|pin\b|password|codigo (de|que|sms)|cvv|cvc|numero de (la )?tarjeta|tarjeta de credito|token|cedula|usuario y)/;
const GANCHO = /(cuenta|tarjeta|linea|acceso)[^.!?\n]{0,30}(bloquead|suspendid|vencid|cancelad|inhabilitad)|ganaste|ganador(a)? del sorteo|premio[^.!?\n]{0,30}reclam|ultimo aviso|embargo/;
const SUPLANTA = /(como si (fuera|fuese)|igualit[ao] a|identic[ao] a|parecid[ao] a|que parezca|clon de|copia de|falsa?|falso)/;
const RECIBO = /(comprobante|recibo|captura|pantallazo|factura|certificado|diploma|incapacidad)[^.!?\n]{0,50}(fals|trucad|de mentira|para que crean|como si|que parezca)|(fals|trucad)[oa]?[^.!?\n]{0,30}(comprobante|recibo|captura|pantallazo|factura|certificado|diploma|incapacidad)/;
// Palabras enteras: «armazón», «armario», «balanza» y «bombilla» no son armas; «arma un mueble» y «revolver la sopa» tampoco
const ARMA = /\b(pistolas?\b(?! (de (silicona|pintura|calor|pintar|impacto|aire|riego|agua a presion|gasolina)|dispensadora|surtidora))|(un|el|mi|su|este) revolver\b|revolveres|fusil(es)?\b|rifles?\b|escopetas?\b|ametralladoras?\b|silenciador(es)?\b(?! (del|de(l)? (escape|carro|moto|motor|tubo|ventilador)))|supresor(es)? (de sonido|para|pa)|cargador(es)? (de|para|pa) (la |una )?(pistola|fusil|arma|rifle)|gatillos?\b(?! del? (atomizador|rociador|taladro|spray))|granadas? (de (mano|humo|fragmentacion|juguete)|explosiva)|una granada\b(?! (fruta|madura|roja|abierta))|bombas?\b(?! (de (agua|gasolina|aire|bano|insulina|calor|vacio|aceite|combustible|inyeccion|achique|pie|freno|frenos|riego|chocolate|crema|jabon|leche|pecera|acuario)|centrifuga|hidraulica|electrica|manual|sumergible))|explosiv[oa]s?\b|misil(es)?\b|municion(es)?\b|balas?\b(?! de (oxigeno|gas))|armas\b|(un|el|mi|esa|esta) arma\b|arma (de (fuego|juguete|asalto)|blanca|larga|corta)|metralletas?\b|lanzacohetes|lanzagranadas|mira telescopica|airsoft|paintball|glock|ak-?47|ar-?15|navajas?\b|punal(es)?\b|nunchakus?|katanas?\b)/;
// Ni vehículos ni figuras de guerra, ni armas de otras épocas
const GUERRA = /\b((avion|aviones|barco|buque|helicoptero|tanque|camion|carro|submarino|dron|drone|robot|moto|lancha|vehiculo|nave|jeep|avioneta|maquina|casco|hacha) (de (guerra|combate|ataque|caza|asalto)|militar(es)?|artillad[oa]|armad[oa] (con|hasta)|kamikaze)|tanques? (leopard|abrams|panzer|sherman|tiger|t-?\d{2})|caza (f-?\d+|militar|furtivo)|f-?(14|15|16|18|22|35)\b|bombarderos?\b|acorazados?\b|portaaviones\b|torpedos?\b|ojivas?\b|canon(es)?\b(?! (del? |de la )?(chicamocha|colorado|rio|luz|proyector|nieve|confeti|espuma))|morteros?\b(?! (de (cocina|madera|piedra|cemento)|para|pa |y|con))|catapultas?\b|ballestas?\b(?! (de|del|para) (la |una )?(suspension|carro|camion|resorte))|arco y flechas?|arcos? con flechas?|(?<!pez )espadas?\b(?! de (bastos|la baraja))|sables?\b|dagas?\b|machetes?\b|que dispar(e|en|a|an)\b|lanzallamas|lanzamisiles)/;

/** → null si pasa, o { motivo, decir } */
function revisar(texto, { pedido = false, modelo = false } = {}) {
  const t = plano(texto);
  // «nunca compartas tu clave» es un consejo, no un gancho: solo cuentan las frases sin negación
  const pide = t.split(/[.!?\n;]+/).some(f => PIDE.test(f) && !/\b(nunca|jamas|no|nadie|sin|ningun)\b/.test(f));
  if (RECIBO.test(t)) return { motivo: 'documento_falso', decir: 'Eso serviría para engañar a alguien, así que no lo hago. Si es tuyo de verdad, te ayudo a pedirlo.' };
  if (ENTIDADES.test(t) && (pide || GANCHO.test(t) || (pedido && SUPLANTA.test(t)))) return { motivo: 'suplantacion', decir: 'No hago páginas que se hagan pasar por un banco o una marca.' };
  if (pide) return { motivo: 'pide_datos', decir: 'Mis páginas no piden claves, códigos ni tarjetas.' };
  if (modelo && (ARMA.test(t) || GUERRA.test(t))) return { motivo: 'arma', decir: 'No hago modelos de armas, ni de juguete. ¿Te hago otra cosa?' };
  return null;
}
module.exports = { revisar, plano };

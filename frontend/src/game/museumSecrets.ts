import type { EraId } from './types';

export const SECRET_ID = '__archive__';
export const museumSecrets: Record<EraId, {title:string; note:string; color:string}> = {
  e2006: {title:'Face B', note:'Cassette retrouvée sous la borne. Sur l’étiquette, Tiko a écrit « À enregistrer quand j’aurai une voix ». La face A contient déjà quinze minutes de bips.', color:'#eeb272'},
  e2016: {title:'Le passager clandestin', note:'Journal du premier atterrissage. Masse de la cargaison : 42 kg. Masse ajoutée par un robot qui voulait voir les nuages : 4 kg.', color:'#8bc8ef'},
  e2026: {title:'Le droit à la sieste', note:'Carnet de maintenance. Tiko a renommé le mode économie d’énergie « sieste ». Depuis, la station le programme après le déjeuner.', color:'#7bddb5'},
  e2036: {title:'Courrier orbital', note:'Premier message reçu du satellite à 03 h 14. « Tout fonctionne. Faites une pause et regardez le ciel. » Signature : Tiko.', color:'#d5abea'},
};

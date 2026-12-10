import RAPIER from '@dimforge/rapier3d-compat'; window.RAPIER_P = RAPIER.init().then(() => { window.RAPIER = RAPIER; return RAPIER; });

/**
 * Everything that stands on the land: woods and rocks, the garden, the buildings, the railway and
 * the pieces players build with. It downloads on its own while the game starts (`whenScenery`),
 * so import only types from here.
 */

export { surfaceMaterial } from '@rendering/world/surface-material'
export { buildLandmarks, growWilds } from '@rendering/world/wilds'
export { Train } from '@systems/track/Train'
export { buildFencePiece, buildPropPiece, buildRoofFrame } from '../park/pieces'
export { propGeometry } from '../world/plant-library'
export { plantMaterial } from '../world/plant-material'
export { layGround, ParkGarden } from './park-garden'
export { buildBoundaryFence } from './structures/boundary-fence'
export { buildEntrancePlaza } from './structures/entrance-plaza'
export { buildExperimentLab, drawLabSignText } from './structures/experiment-lab'
export { buildFoodStore } from './structures/food-store'
export { buildMainGate } from './structures/main-gate'
export { buildRangerStation } from './structures/ranger-station'
export { buildTrain } from './structures/train'
export { buildTrainTrack } from './structures/train-track'

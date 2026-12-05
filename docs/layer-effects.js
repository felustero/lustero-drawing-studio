export function clippingBase(layers, layer) {
  for (let index = layers.indexOf(layer) - 1; index >= 0; index--) {
    const candidate = layers[index];
    if (candidate.groupId !== layer.groupId) return null;
    if (!candidate.clipped && candidate.imagePlacement?.role !== 'guide') return candidate;
  }
  return null;
}

export const maskPixelBudget = 8_000_000;

export function layerGroup(project, layer) {
  return layer.groupId && project.groups?.find((group) => group.id === layer.groupId);
}

export const layerVisible = (project, layer) => layer.visible && layerGroup(project, layer)?.visible !== false;
export const layerLocked = (project, layer) => layer.locked || layerGroup(project, layer)?.locked === true;

export function rasterLayer(layer) {
  return !layer.objects && !layer.pattern && !layer.imagePlacement;
}

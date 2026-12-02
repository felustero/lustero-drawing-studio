import { clamp, PAPER } from './engine.js';

export const imageRoles = { layer: 'Camada', reference: 'Referência', guide: 'Guia' };
export const minImageScale = .005;
export const maxImageScale = 160;

export function fitImage(image, width, height, angle = 0) {
  const radians = angle * Math.PI / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return {
    x: width / 2, y: height / 2,
    scale: clamp(Math.min(width / (image.width * cos + image.height * sin),
      height / (image.width * sin + image.height * cos)), minImageScale, maxImageScale)
  };
}

export function drawPlacedImage(ctx, image, placement) {
  const { x, y, scale, angle, flipX, flipY } = placement;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.scale(flipX ? -scale : scale, flipY ? -scale : scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
  ctx.restore();
}

export function paintPlacedLayer(layer, image, placement) {
  layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  drawPlacedImage(layer.ctx, image, placement);
  layer.imagePlacement = placement;
  layer.bitmap = null;
}

export function placementPreview(canvas, image, frame, drawBelow, drawAbove, readPlacement, move) {
  const { width, height } = frame;
  const ratio = Math.min(1, 720 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.style.setProperty('--placement-ratio', width / height);
  const ctx = canvas.getContext('2d');
  let drag;
  function paint() {
    const { opacity, blend, ...placement } = readPlacement();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(canvas.width / width, canvas.height / height);
    drawBelow(ctx);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = blend;
    drawPlacedImage(ctx, image, placement);
    ctx.restore();
    drawAbove(ctx);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
  canvas.onpointerdown = (event) => {
    if (drag || event.button !== 0) return;
    const { x, y } = readPlacement();
    drag = { id: event.pointerId, x, y, clientX: event.clientX, clientY: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = (event) => {
    if (drag?.id !== event.pointerId) return;
    const box = canvas.getBoundingClientRect();
    move(drag.x + (event.clientX - drag.clientX) * width / box.width,
      drag.y + (event.clientY - drag.clientY) * height / box.height);
  };
  canvas.onlostpointercapture = () => { drag = null; };
  return paint;
}

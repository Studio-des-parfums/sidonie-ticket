export const LABEL_WIDTH_MM = 30;
export const LABEL_HEIGHT_MM = 40;

const PIXELS_PER_BYTE = 8;
const ARTWORK_URL = "/label-artwork.jpeg";
const FONT_FAMILY = '"Bodoni MT", Didot, "Times New Roman", serif';

let artworkPromise;

export function getLabelRasterSize(dpi = 300) {
  if (!Number.isFinite(dpi) || dpi <= 0) {
    throw new RangeError("La résolution d’impression est invalide.");
  }

  const rawWidth = (LABEL_WIDTH_MM * dpi) / 25.4;
  const width = Math.round(rawWidth / PIXELS_PER_BYTE) * PIXELS_PER_BYTE;
  const height = Math.round((LABEL_HEIGHT_MM * dpi) / 25.4);

  return { width, height };
}

export function assertLabelData({ creationName, creationNumber }) {
  if (!String(creationName ?? "").trim()) {
    throw new Error("Le nom de création est absent.");
  }
  if (!String(creationNumber ?? "").trim()) {
    throw new Error("Le numéro de création est absent.");
  }
}

function loadArtwork() {
  if (!artworkPromise) {
    artworkPromise = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Le graphisme de l’étiquette n’a pas pu être chargé."));
      image.src = ARTWORK_URL;
    }).catch(error => {
      artworkPromise = undefined;
      throw error;
    });
  }
  return artworkPromise;
}

function fitFontSize(context, text, maxWidth, dpi, maximumPt, minimumPt) {
  for (let sizePt = maximumPt; sizePt >= minimumPt; sizePt -= 0.5) {
    context.font = `400 ${(sizePt * dpi) / 72}px ${FONT_FAMILY}`;
    if (context.measureText(text).width <= maxWidth) return sizePt;
  }
  return minimumPt;
}

function drawCenteredText(context, text, y, maxWidth, dpi, maximumPt, minimumPt) {
  if (!text) return;
  const sizePt = fitFontSize(context, text, maxWidth, dpi, maximumPt, minimumPt);
  context.font = `400 ${(sizePt * dpi) / 72}px ${FONT_FAMILY}`;
  context.fillText(text, context.canvas.width / 2, y, maxWidth);
}

export async function renderLabelCanvas({ creationName, creationNumber, currentDate, dpi = 300 }) {
  const { width, height } = getLabelRasterSize(dpi);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Impossible de préparer l’aperçu de l’étiquette.");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);

  const artwork = await loadArtwork();
  const scale = Math.min(width / artwork.naturalWidth, height / artwork.naturalHeight);
  const artworkWidth = artwork.naturalWidth * scale;
  const artworkHeight = artwork.naturalHeight * scale;
  context.drawImage(
    artwork,
    (width - artworkWidth) / 2,
    (height - artworkHeight) / 2,
    artworkWidth,
    artworkHeight
  );

  context.fillStyle = "#262321";
  context.textAlign = "center";
  context.textBaseline = "middle";
  const maxTextWidth = width * 0.78;
  const firstLineY = height * 0.47;
  const lineHeight = (dpi * 2.4) / 25.4;

  drawCenteredText(context, String(creationName ?? "").trim(), firstLineY, maxTextWidth, dpi, 7, 4.5);
  drawCenteredText(context, String(creationNumber ?? "").trim(), firstLineY + lineHeight, maxTextWidth, dpi, 6, 4.5);
  drawCenteredText(context, String(currentDate ?? "").trim(), firstLineY + lineHeight * 2, maxTextWidth, dpi, 5.5, 4.5);

  return canvas;
}

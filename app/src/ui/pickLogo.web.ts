/**
 * Webversie: laat de gebruiker een afbeelding kiezen (galerij, screenshot of foto) en maakt er een vierkant PNG van 256x256
 * op een witte achtergrond van (zelfde stijl als de logo's uit de catalogus). Geeft null terug als er niets gekozen wordt.
 */
export async function pickLogo(): Promise<Blob | null> {
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
  if (!file) return null;

  const bmp = await createImageBitmap(file);
  const size = 256, pad = 20;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Afbeelding verwerken lukt niet in deze browser.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  const scale = Math.min((size - pad * 2) / bmp.width, (size - pad * 2) / bmp.height);
  const w = bmp.width * scale, h = bmp.height * scale;
  ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}

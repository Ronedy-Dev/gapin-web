/** Réduit une photo avant l'envoi (réseau lent, limite du serveur). Le serveur la ré-encode ensuite. */
export async function compress(file: File, max: number): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no_canvas");
  context.fillStyle = "#ffffff"; // un PNG transparent ne devient pas noir
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no_blob"))), "image/jpeg", 0.82),
  );
}

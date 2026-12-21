// Reduz a imagem da Aula no navegador antes de gravar: até 1200 px no lado maior, JPEG.
const LADO_MAX = 1200;
const QUALIDADE = 0.85;

export async function reduzirImagem(arquivo: File): Promise<{ base64: string; url: string }> {
  if (!arquivo.type.startsWith("image/")) throw new Error("O arquivo escolhido não é uma imagem.");
  const bitmap = await createImageBitmap(arquivo).catch(() => {
    throw new Error("Não consegui abrir essa imagem. Tente um JPG ou PNG.");
  });
  const escala = Math.min(1, LADO_MAX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // PNG com transparência fica com fundo branco no JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", QUALIDADE);
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), url: dataUrl };
}

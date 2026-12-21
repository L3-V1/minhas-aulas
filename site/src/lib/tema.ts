// Cores e fontes de worker/tema/tokens.json como variáveis CSS (--papel, --marca-texto...) e
// o endereço das fontes no Google Fonts. Usado por Base.astro e pela página do painel.
import tokens from "../../../worker/tema/tokens.json";

// Pilhas de fonte: a fonte do tema primeiro, as de reserva depois.
const reservas: Record<string, string> = {
  manuscrita: '"Comic Sans MS", cursive',
  texto: "Verdana, sans-serif",
};

export const variaveisTema = [
  ...Object.entries(tokens.cores).map(([nome, cor]) => `--${nome.replaceAll("_", "-")}: ${cor};`),
  ...Object.entries(tokens.fontes).map(([nome, fonte]) => `--${nome}: "${fonte}", ${reservas[nome] ?? "sans-serif"};`),
].join(" ");

const familias = Object.values(tokens.fontes)
  .map((fonte) => `family=${fonte.replaceAll(" ", "+")}:wght@400;700`)
  .join("&");

export const urlFontes = `https://fonts.googleapis.com/css2?${familias}&display=swap`;

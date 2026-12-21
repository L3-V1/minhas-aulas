import { render } from "preact";
import Painel from "./Painel";

export function montar(onde: HTMLElement) {
  onde.replaceChildren();
  render(<Painel />, onde);
}

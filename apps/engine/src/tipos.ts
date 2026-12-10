/** A cópia de cada painel na prévia do cartão de opções tem a chave dele com este final. */
export const PREVIEW = "#previa";

/** A altura que o painel informou; `empty` o esconde fora do editor. */
export interface Height {
  height: number;
  empty: boolean;
  /** A largura que o conteúdo pede (só no painel com `autoWidth`). */
  width?: number;
}

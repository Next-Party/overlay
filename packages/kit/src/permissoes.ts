/**
 * O que um addon pode pedir a quem o hospeda. A lista é fechada: o host nega o que não está no manifesto, e o
 * manifesto só aceita o que está aqui. Nenhuma delas toca no cliente do jogo: não lê a memória dele, não injeta
 * código, não manda tecla nem clique e não recorta nem amplia a tela dele.
 */
export const PERMISSIONS = {
  "game.chatLogs":
    "Lê os logs de chat que o próprio jogo grava no PC para o jogador, só dos canais que a pessoa escolheu. É leitura de arquivo: o jogo não é aberto nem tocado.",
  "game.gameLogs":
    "Lê o log que o próprio jogo grava no PC (avisos de combate, de coleta e afins). É leitura de arquivo: o jogo não é aberto nem tocado.",
  "clipboard.onShortcut":
    "Lê a área de transferência só no momento em que a pessoa aperta o atalho do addon. Nunca lê sozinho nem em segundo plano.",
  "game.windows":
    "Lista as janelas do jogo, mostra miniaturas delas e traz para a frente a que a pessoa escolher. Não manda tecla nem clique ao jogo.",
  shortcuts:
    "Recebe os atalhos de teclado que o addon registrou: o host lê a tecla e avisa o addon. Nunca manda tecla a outro programa.",
  "game.files":
    "Lê os arquivos que o próprio jogo grava no PC, só nas pastas que o manifesto declara e só os nomes que ele diz. É leitura de arquivo: o jogo não é aberto nem tocado.",
  "game.addonFiles":
    "Grava os arquivos do próprio addon dentro da pasta do jogo que o manifesto declara (como um addon do jogo em Interface/AddOns). Não grava fora dela nem mexe nos arquivos do jogo.",
  overlay:
    "Põe os painéis do addon na janela transparente por cima do jogo. A janela é do host: não recorta, não amplia e não lê a tela do jogo.",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_NAMES = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && Object.hasOwn(PERMISSIONS, value);
}

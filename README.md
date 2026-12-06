# Overlay

Um overlay genérico para jogos, para qualquer programa usar.

- **Motor:** a sobreposição transparente sobre o jogo, com editor de posição, tamanho, opacidade e atalhos.
- **Temas:** o visual do overlay como módulo, só com variáveis de CSS. Tema novo entra por PR.
- **Kit de addons:** o formato do manifesto e a interface com quem hospeda o addon. Cada addon entrega a própria interface (HTML e dados) e os painéis que põe sobre o jogo; quem usa o addon escolhe como exibir.

**O que nenhum addon faz:** ler a memória do jogo, mandar tecla ou clique ao jogo, recortar ou ampliar a tela do jogo, ou automatizar qualquer ação dentro dele.

Em construção. O primeiro conjunto de addons é o do EVE Online: [Next-Party/eve-addons](https://github.com/Next-Party/eve-addons).

# Overlay

Um overlay genérico para jogos, para qualquer programa usar. Não sabe de nenhum jogo: cada jogo chega pelos addons e
pelo tema.

- **Motor** ([`apps/engine`](apps/engine)): a página transparente que fica sobre o jogo. Põe cada painel de addon num
  iframe isolado. Sobre o jogo, cada card arrasta pela barra de título, recolhe e trava (travado, o clique vai ao
  jogo). No editor: barra de ferramentas em cada card, opções do addon com prévia, tamanho (60–200%) e opacidade
  (10–100%), encaixar na grade, setas para ajustar e Esc para sair. O lugar é guardado em frações da tela, então vale em qualquer resolução.
- **Temas** ([`temas/`](temas)): o visual do overlay como módulo, só com variáveis de CSS. O motor não tem cor
  própria. Tema novo entra por PR.
- **Kit de addons** ([`packages/kit`](packages/kit)): o formato do manifesto, o SDK de dentro do addon e o SDK de quem
  hospeda. Cada addon entrega a própria interface (HTML e dados), os painéis que põe sobre o jogo e, se precisar, uma
  página de fundo sem tela; quem hospeda escolhe como exibir.

Quem hospeda (o NextParty, por exemplo) abre o motor numa janela transparente sobre o jogo, entrega os painéis
instalados e o tema, guarda o layout e atende os pedidos dos addons, só os que o manifesto declarou.

**O que nenhum addon faz:** ler a memória do jogo, injetar código nele, mandar tecla ou clique ao jogo, recortar ou
ampliar a tela do jogo, ou automatizar qualquer ação dentro dele. As permissões que um addon pode pedir estão em
[docs/manifesto.md](docs/manifesto.md), e nenhuma toca no cliente do jogo.

## Documentos

- [Demo](https://next-party.github.io/overlay/dev.html): o motor com os painéis de exemplo, no navegador. F8 abre o
  editor, F9 esconde tudo. Publicada pelo GitHub Pages a cada push no `main`.
- [verificar.html](https://overlay.nextpartyapp.com/verificar.html): cole o endereço do manifesto do seu addon e veja
  o que está pronto e o que falta, com a prévia de cada painel.
- [docs/guia-do-painel.md](docs/guia-do-painel.md): **comece aqui** para pôr o seu addon sobre o jogo: o que entregar,
  o que acontece quando falta cada parte e como testar.
- [docs/manifesto.md](docs/manifesto.md): o manifesto de um addon, as três páginas e as permissões.
- [docs/protocolo.md](docs/protocolo.md): as mensagens entre addon, motor e host, e as regras de origem.

## Rodar na sua máquina

Precisa do Node 24.

```sh
npm ci
npm run dev        # http://127.0.0.1:5173/dev.html
```

A página `dev.html` é um host de teste: abre o motor com dois painéis de exemplo e uma página de fundo
([`apps/engine/demo`](apps/engine/demo)), servidos de outra origem (`localhost`), como no uso real. F8 abre o editor,
F9 esconde tudo, e dá para trocar o tema.

Antes de abrir um PR:

```sh
npm run lint
npm run typecheck
npm test
npm run validar    # temas, conjuntos, manifestos e nenhuma cor solta no código
npm run build      # o motor em apps/engine/dist e o índice em dist/registro.json
```

A CI roda tudo isso a cada push e PR e guarda o motor e o índice como artefato.

## Tema novo

1. Crie `temas/<id>/` com:
   - `tema.json`: `{ "id": "<id>", "name": "…", "description": "…" }`;
   - `tema.css`: um bloco `:root { … }` só com variáveis. Todas as `--overlay-*` da lista em
     [`packages/kit/src/tema.ts`](packages/kit/src/tema.ts) são obrigatórias; pode haver outras do jogo (o tema `eve`
     traz as cores de segurança e de reputação). Nada de `url()` ou `@import`: tema só pinta.
2. `npm run validar` e abra o PR. Depois do merge, o tema entra no `registro.json`.

## Conjunto de addons novo

Os addons ficam no repositório de quem os escreve. Aqui entra só a entrada que aponta para eles, presa a um commit:
veja [conjuntos/README.md](conjuntos/README.md). Cada conjunto entra por PR revisado e aparece sozinho em quem usa o
índice. Os addons do EVE Online estão em [Next-Party/eve-addons](https://github.com/Next-Party/eve-addons).

## Licença

MIT. Veja [LICENSE](LICENSE).

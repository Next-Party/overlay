# O jogo (`jogo.json`)

Cada site de addons publica os addons de **um** jogo e, na raiz, um `jogo.json` que descreve esse jogo. Quem hospeda
(o site e o programa de Windows) lê este arquivo para:

- listar os addons do jogo, na ordem, sem guardar a lista no código;
- achar a janela do jogo: os atalhos, a área de transferência e os painéis sobre o jogo só valem com ela aberta ou na
  frente;
- mostrar onde está o código de cada addon e o aviso legal do jogo.

Assim, **addon novo de um jogo que já existe é só um push** no repositório de addons, e **jogo novo é um site novo
de addons**: nenhum dos dois pede versão nova de quem hospeda.

```json
{
  "module": "poe2",
  "game": "path-of-exile-2",
  "name": "Path of Exile 2",
  "windows": [{ "exe": "^pathofexile.*\.exe$", "title": "^Path of Exile 2(\s|$)" }],
  "addons": ["poe2-cambio", "poe2-item", "poe2-build", "poe2-campanha"],
  "code": "https://github.com/Next-Party/poe2-addons/tree/main/addons/{id}",
  "notice": "Not affiliated with or endorsed by Grinding Gear Games."
}
```

| Campo | Obrigatório | O que é |
| --- | --- | --- |
| `module` | sim | O nome do jogo em quem hospeda, em kebab-case (até 40). Todo addon do jogo tem id `"{module}-…"`. |
| `game` | sim | O jogo, igual ao `game` dos manifestos dos addons. |
| `name` | sim | O nome do jogo (até 60). |
| `windows` | sim | De 1 a 8 regras `{ exe, title? }`: expressões regulares (até 200 letras) sobre o nome do executável, em minúsculas, e sobre o título da janela. Uma janela é do jogo se casar com alguma regra. |
| `addons` | sim | Os ids dos addons, na ordem em que aparecem (até 64). Cada um tem `{id}/manifest.json` ao lado do `jogo.json`. |
| `code` | não | Onde ver o código de cada addon: endereço https com `{id}`, que vira o id do addon. |
| `notice` | não | O aviso legal do jogo, para o rodapé (até 300). |
| `folders` | não | Onde a pasta do jogo costuma ficar (até 8): caminhos que começam por `%PROGRAMFILES%`, `%PROGRAMFILES(X86)%`, `%LOCALAPPDATA%`, `%APPDATA%`, `%USERPROFILE%` ou `%DOCUMENTS%`, sem `*` nem `..`. São o `{game}` das pastas dos addons, junto da pasta do executável do jogo aberto e das que a pessoa escolher. |

Campo desconhecido é erro. A regra está em `validateGame` ([`packages/kit/src/jogo.ts`](../packages/kit/src/jogo.ts)).

**Só título e executável.** A regra de janela nunca lê nada do jogo: nem memória, nem tela, nem arquivo.

Em geral o repositório de addons gera o `jogo.json` no build: um `jogo.json` base sem `addons` e a lista montada
das pastas que têm `manifest.json`. Assim, criar a pasta de um addon basta para ele entrar na lista.

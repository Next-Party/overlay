# Conjuntos de addons

Cada arquivo aqui é um conjunto de addons aprovado: `conjuntos/<id>.json`. A CI junta todos no `registro.json`, e
quem usa o índice passa a listar o conjunto sozinho.

```json
{
  "id": "meu-jogo",
  "name": "Addons do Meu Jogo",
  "game": "meu-jogo",
  "description": "O que os addons fazem, em uma frase.",
  "repository": "https://github.com/quem/addons-do-meu-jogo",
  "commit": "40 caracteres do commit revisado",
  "index": "https://endereço publicado pela CI do conjunto/indice.json"
}
```

## Como um conjunto entra

1. Abra um PR com o arquivo. O `id` é o nome do arquivo.
2. A equipe revisa o código do repositório **naquele commit**: o que os addons fazem, as permissões que cada
   manifesto pede e se o código só usa essas permissões. Nenhum addon pode ler a memória do jogo, mandar tecla ou
   clique ao jogo, recortar ou ampliar a tela dele ou automatizar ações dentro dele.
3. Versão nova do conjunto é outro PR, trocando o `commit`. O que roda é sempre o que saiu do commit revisado.

Por enquanto não há conjunto aprovado.

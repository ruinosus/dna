# Guia da squad: o inventário do seu jogo em DNA

Cada jogo da fábrica tem um **inventário**: o que ele tem (mecânicas e conjuntos de dados), onde isso mora no
repositório e quanto o DNA já consegue dizer. A squad dona do jogo é quem melhor sabe: ela escreve o inventário do
próprio jogo, numa pasta só dela. Tudo em DNA, para que a fábrica procure em todos os jogos com uma língua só.

## 1. Leia o repositório do jogo

Abra o repositório (privado) e liste o que é dado e mecânica: as pastas de configuração, as tabelas, os textos, as
flags. Uma mecânica é o que um game designer chamaria pelo nome: «a pesca em 3 tempos», «o álbum», «as missões do
capitão», «o save», «as flags». Um conjunto de dados grande (todos os itens, todos os textos) também conta como uma.

## 2. Escreva o Jogo (um arquivo)

`<jogo>.jogo.dna.yaml`, na pasta do inventário do seu jogo:

```yaml
apiVersion: github.com/ruinosus/keepforge/v1
kind: Jogo
metadata:
  name: meu-jogo
spec:
  title: Meu Jogo
  repo: dono/meu-jogo
  private: true
  state: ativo            # ativo | pausado | prototipo
  squad: squad-do-jogo
  base: o-kit-usado       # opcional: a base em que o jogo foi feito
  data: [src/shared/Config]
```

## 3. Escreva uma Mecanica por mecânica (um arquivo cada)

`<mecanica>.mecanica.dna.yaml`, na mesma pasta:

```yaml
apiVersion: github.com/ruinosus/keepforge/v1
kind: Mecanica
metadata:
  name: pesca-raridades
spec:
  title: Peixes e raridades
  jogo: meu-jogo
  area: pesca             # pesca receita construcao coleta combate economia progressao npc quest
                          # interface clima mapa save flags monetizacao texto som arte
  resumo: Os peixes por raridade, zona e hora, e a chance de cada um.   # 2 linhas no máximo
  onde: [src/shared/Config/Peixes.luau]                                 # caminhos a partir da raiz do repositório
  entradas: 32
  campos: [id, tier, baseWeight, basePrice, zones]
  kind: Pesca             # o Kind DNA que a descreve; um Kind novo: escreva o nome e `proposto: true`
  cobertura: parcial      # nenhuma | parcial | completa
  lacunas: [a mutação por clima]   # o que o Kind não diz; obrigatório quando parcial
  exporta: src/shared/Config/Peixes.luau
  dono: squad-do-jogo
  compartilhada: [outro-jogo]      # outros jogos que usam a mesma mecânica
  fonte: jogo             # jogo | base | ferramenta: de quem é o dado
  status: proposta        # proposta | aprovado: os números ainda são (p)?
  extensoes:              # campos que um Kind existente precisa para dizer tudo
    - {kind: Pesca, campos: [mutations, zoneHalf]}
```

- **Dado da base** (um kit em que o jogo foi feito, somente leitura): `fonte: base` e `somenteLeitura: true`. Uma
  mudança vira um patch, e o jogo lê um espelho, que vai em `exporta`.
- **Constante no código**, fora do Config: `hardcoded: true`. É a primeira coisa a mover para dado.
- **Grande ou gerado**: `volume: "126 flags"` diz o tamanho, e `gerado: true` diz que uma ferramenta gera aquilo (a
  arte, um conversor).
- **Nunca cobrir**: `naoCobrir: {motivo: …}`, com `cobertura: nenhuma` e sem `kind`. Serve para saída de ferramenta,
  esquema de save e **dado pessoal**, como ids de testadores, que nunca vão ao DNA. A matriz conta esses à parte, não
  como lacuna.
- **Código ou comportamento** (câmera, telas, IA): `somenteDocumentar: true`, com `cobertura: nenhuma` e sem `kind`.
- **Tabelas de dados** (itens, receitas, lojas, textos, flags): em vez de escrever à mão, importe o Config.
  `npx @ruinosus/dna import src/shared/Config/Itens.luau --out <pasta> --api github.com/<dono>/v1` escreve o Kind e os
  dados, e confere a ida e a volta. Depois a Mecanica diz `kind:` com o Kind que o importador escreveu.

- **cobertura**: `completa` quando o Kind diz tudo (e então não há lacunas); `parcial` diz o que falta em
  `lacunas`; `nenhuma` quando ainda não foi escrito em DNA ou não há Kind.
- **Sem Kind para a mecânica?** Proponha um: `kind: Clima`, `proposto: true`, `cobertura: nenhuma`. A matriz mostra
  os Kinds propostos com `*`: é a lista do que a linguagem precisa ganhar.
- **Dado real fica no privado.** O inventário diz *onde* e *quanto*. Ele não copia os dados.

## 4. Confira

```
node scripts/build.mjs <pasta-do-inventario> --check --root meu-jogo=<raiz do repositório do jogo>
```

O conferidor recusa, cada erro com a linha: um jogo que não existe, um Kind que o DNA não conhece (sem `proposto`),
um arquivo de `onde` que não está no repositório, cobertura completa com lacunas, parcial sem lacunas, uma área fora
da lista. Corrija e confira de novo.

## 5. Veja a matriz

```
npx @ruinosus/dna matrix <pasta-do-inventario> [--out <pasta>]   # áreas e Kinds × jogos, e a página coverage-matrix.html
npx @ruinosus/dna find pesca <pasta-do-inventario>                # por área, Kind, cobertura, jogo ou um texto
```

Com a pasta da fábrica inteira (uma subpasta por jogo), a matriz cruza todos os jogos e confere também os
`compartilhada`. A página abre offline: o filtro procura por texto, cobertura e jogo, e um clique numa célula mostra
as mecânicas daquela área.

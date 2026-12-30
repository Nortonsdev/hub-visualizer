# Hub Visualizer

Veja, pesquise e baixe as sprites de **qualquer servidor** a partir do `Tibia.dat` e do `Tibia.spr` do cliente.
Feito por **Nort0n**.

![Painel do Hub Visualizer](docs/painel.png)

## Baixar e usar

### [⬇ Baixar o Hub Visualizer para Windows](https://github.com/Nortonsdev/hub-visualizer/releases/latest/download/HubVisualizer.zip)

1. Baixe o zip no link acima. O programa pronto (`HubVisualizer.exe`) está dentro dele, não precisa instalar nem compilar.
2. **Extraia o zip inteiro** em uma pasta. Não abra o programa de dentro do zip.
3. Abra o `HubVisualizer.exe`.
4. Clique em **Escolher Tibia.dat** e aponte para o cliente do seu servidor. O `Tibia.spr` precisa estar na mesma pasta.

Pronto. Para usar outro servidor, clique no nome do cliente no menu e depois em **Adicionar cliente**. Dá para ter vários na lista e trocar quando quiser.

Precisa de Windows 10 ou 11 de 64 bits. O WebView2, que mostra a interface, já vem no Windows atualizado.

## O que ele faz

- Mostra outfits, itens, efeitos e mísseis animados.
- Mostra a sprite grande e animada na lateral ao passar o mouse na lista, com botões para girar, pausar e baixar.
- Busca por nome, id, faixa (`100-200`), lista (`1,5,9`) ou sprite (`spr:1234`).
- Baixa em **PNG**, **JPEG** e **OBD** (Object Builder), um por vez ou vários de uma vez.
- Baixa a **sheet completa no formato do Object Builder**: colunas = direções (cima, direita, sul, esquerda) e linhas = quadros da animação.
- Lê os arquivos direto, sem converter e sem alterar nada. Costuma abrir em segundos.
- Mostra o que entrou de novo quando o `.dat` muda.

![Lista de outfits com a prévia na lateral](docs/lista.png)

![Tela de um outfit](docs/detalhe.png)

## Clientes que funcionam

O formato é descoberto sozinho.

| | Suportado |
|---|---|
| Versão do `.dat` | 7.80 até 10.98 |
| Extras | extended, transparência, frame durations, frame groups |
| Tamanho da sprite | 32, 64 e 128 px |

Não abre cliente com `.dat` ou `.spr` criptografado, nem os de versão 11 em diante (`appearances.dat`).
Em outfits com frame groups, aparece a animação de andar.

## Nomes

O `.dat` não guarda nomes. Você pode dar nome a cada objeto na tela dele, ou importar uma lista em **Clientes > Importar nomes**:

```
[outfits]
7 = charizard
510 = shiny charizard

[items]
2160 = crystal coin
```

Se houver um `nomes.txt` na pasta do cliente, ele é carregado sozinho na primeira vez.
Quando o nome do outfit é de um Pokémon, ele também aparece na aba **Pokémon**, com tipo e número da Pokédex.

## Compilar

Precisa do [.NET SDK 8](https://dotnet.microsoft.com/download) ou mais novo.

```
git clone https://github.com/Nortonsdev/hub-visualizer
cd hub-visualizer
dotnet build -c Release
```

O programa sai em `bin\Release`.

| Pasta | O que tem |
|---|---|
| `src/Cliente.cs` | leitura do `.dat` e do `.spr` |
| `src/Biblioteca.cs` | lista de clientes, nomes e dados para a interface |
| `src/Exportador.cs` | PNG, JPEG e OBD |
| `src/Programa.cs` | a janela |
| `app` | a interface (HTML, CSS e JavaScript) |
| `exemplo` | cliente de exemplo e o script que o cria |

## O antivírus reclamou?

O programa não tem assinatura digital, que é paga, e antivírus às vezes estranham programas novos sem ela. Você pode conferir por conta própria:

- O código está todo aqui.
- O zip de cada versão é compilado pelo próprio GitHub, e o registro fica na aba [Actions](https://github.com/Nortonsdev/hub-visualizer/actions).
- O arquivo `HubVisualizer.zip.sha256` permite conferir se o seu download é o original.

Baixe só por aqui. Se o alerta continuar, [abra uma issue](https://github.com/Nortonsdev/hub-visualizer/issues) com o nome que o antivírus mostrou.

## Licença e créditos

**Crédito ao Nort0n pela ferramenta, que é de uso livre.** Você pode usar, estudar, modificar e compartilhar de graça. **É proibido vender**, e os créditos precisam ser mantidos.

A licença é a [PolyForm Noncommercial 1.0.0](LICENSE), com as regras de [CREDITOS.md](CREDITOS.md). A ferramenta não inclui sprites de nenhum servidor nem assume a autoria delas.

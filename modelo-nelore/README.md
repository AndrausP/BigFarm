# Modelo Nelore: retrato de bovinos igual à referência

Esta pasta guarda o trabalho em andamento para continuar em outro PC.

**Objetivo:** todo bovino do jogo deve ficar no mesmo padrão de `referencia-nelore.png`.

**Abordagem:** a própria referência vira um **molde**. A genética do animal repinta e deforma o molde, em vez de desenhar a vaca do zero. A tentativa de desenhar do zero por código (a versão atual de `js/bovine.js`) ficou abaixo da referência.

## Arquivos
| Arquivo | O que é |
|---|---|
| `referencia-nelore.png` | Arte de referência original (1556×1011, feita por IA, com grade de pixel irregular). |
| `nelore-nativo-190x119.png` | A referência convertida para a grade real de pixels (190×119), praticamente idêntica. |
| `nelore-nativo-x6.png` | A mesma imagem ampliada 6× para ver. |
| `grade-coordenadas.png` | A imagem nativa com grade a cada 10 px. O recorte começa em x=20, y=5, e as linhas vermelhas ficam em x/y = 50, 100, 150. Use para achar coordenadas. |
| `mapa-partes-x6.png` | O rótulo de cada pixel: bege = pelagem, preto = contorno, laranja = chifre, magenta = focinho, azul = casco, verde = vassoura do rabo, vermelho = olho, amarelo = brilho do olho, rosa = orelha por dentro, marrom = pele. |
| `bovine-template.js` | **Rascunho NÃO testado** do renderizador novo baseado no molde. |
| `../tools/build_template.py` | Script que gera `js/cattle-template.js` (pixels + rótulos em base64) a partir da imagem nativa. |
| `../js/cattle-template.js` | O molde já gerado. |

## Como regenerar o molde
```bash
pip install proper-pixel-art pillow numpy
ppa dev/ref-nelore.png -o tools/out/nelore_native.png        # converte para a grade real (190x119)
python tools/build_template.py tools/out/nelore_native.png    # gera js/cattle-template.js + tools/out/labels_x6.png
```
As caixas de região (cabeça, orelhas, olho, focinho, chifres, cascos, pernas, cupim, barbela) estão em `BOX`, no começo do script. Elas usam coordenadas da grade nativa e valem para o molde da Nelore.

## Próximos passos
1. Ligar o rascunho:
   - Copie `modelo-nelore/bovine-template.js` por cima de `js/bovine.js`.
   - Adicione `<script src="js/cattle-template.js"></script>` antes de `js/bovine.js` no `index.html`.
   - Adicione `<script src="../js/cattle-template.js"></script>` no `dev/galeria.html`.
2. Testar na galeria. O Playwright precisa de servidor:
   ```bash
   python -m http.server 8765
   ```
   Depois abra http://127.0.0.1:8765/dev/galeria.html. A galeria também abre direto, com duplo clique.
3. Conferir na galeria:
   - **Nelore fêmea**: tem que sair idêntica à referência. O código usa o pixel original quando a cor genética é o cinza Nelore.
   - **Angus**: sem cupim e sem chifre, preto com brilho.
   - **Holandesa**: malhada, com listra branca na cara.
   - **Hereford**: cara branca e peito/barriga brancos.
   - **Jersey**: anel claro em volta do focinho.
   - **Gir**: orelha longa e caída, chifre caído.
   - **Cruzamentos**: Nelore × Angus e Holandesa × Jersey.
4. Ajustes que provavelmente vão precisar:
   - O degrau do contorno quando o cupim é abaixado.
   - A curva da barbela das taurinas.
   - A posição dos chifres (base em [139.5, 23] e [151.5, 20.5]).
   - A forma da orelha caída do Gir.
   - A intensidade da rampa dos pretos.
5. **Para ficar exatamente igual em toda raça:** gere uma imagem por raça no mesmo estilo.
   - Dá para fazer de graça no ChatGPT, Gemini ou Bing Image Creator. Anexe a referência e peça: *"mesmo estilo e enquadramento desta imagem, vaca da raça X, de perfil virada para a direita, fundo verde liso"*.
   - Converta com `ppa` e rode o script ajustando o `BOX` daquele molde.
   - Depois, carregue os moldes por raça e escolha o molde pela raça principal do animal.

## Como a genética entra (no rascunho)
- **Cor**: cada pixel vira uma posição (0..1) na faixa de tons da sua região no molde. Essa posição é aplicada na rampa de 5 tons da cor genética, então as sombras e os clusters da referência se mantêm.
- **Padrões** (malhado, cara branca, faixa, tigrado, ruão, pintado, cabeça escura, lama) seguem o `G` de `Genome.phenotype`.
- **Forma**:
  - `G.hump`: cupim (abaixa ou levanta as colunas x 99..125).
  - `G.dewlap`: barbela (sobe a borda de baixo, x 124..146).
  - Chifres: `G.hornLen`, `G.hornShape`, `G.hornSpread` e `G.hornThick`, desenhados como curva com sombra.
  - Perna: `G.legLen` × perfil (repete ou remove a linha y=88).
  - Corpo: `G.bodyLen` × perfil (colunas a partir de x=90).
  - Úbere: `G.udder`.
- O **perfil da raça** é misturado pela pureza do animal, que é herdada a cada cruza. Por isso o mestiço sai intermediário.

## Ferramentas pesquisadas
- [proper-pixel-art](https://pypi.org/project/proper-pixel-art/): a que foi usada. É grátis e detecta grade irregular.
- [perfectPixel](https://github.com/harjeb/perfectPixel), [spritegrid](https://pypi.org/project/spritegrid/), [Pixel Rehab](https://arcade.pirillo.com/pixel-rehab.html) e [Tidy Pixel Art](https://phaser.io/tools/tidy-pixel-art): alternativas para converter imagem de IA em pixel real.

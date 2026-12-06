# VoxelAnimals — Fazenda (versão web 2D)

Jogo de criação de gado com genética real, top-down 3/4 em pixel art.
Port para navegador da Fazenda do Roblox (`../VoxelAnimals`).

## Como jogar
Dê **duplo clique em `index.html`**. Não precisa instalar nada, nem de internet ou servidor.
O jogo salva sozinho no navegador (localStorage) a cada 15 s. Saves antigos (v1 e v2) são migrados para o v3 automaticamente: genes novos, nome, personalidade e saúde. Para backup, use **Menu → Exportar save**.
No celular ou tablet aparecem um joystick e botões de toque (pode forçar em ⚙️ Configurações).

| Tecla | Ação |
|---|---|
| WASD / setas | andar (Shift corre) |
| E | interagir: porteira, barco, balança, casa, bebedouro (encher), ordenha, laboratório, casinha, correio, troféus |
| C | curral de cruza (ou clique no piso do curral) |
| L | laçar a vaca mais perto / soltar |
| Q | 🐕 cachorro junta as vacas soltas e traz até você |
| Clique na vaca | ficha completa |
| H / P / V / N / G / J | rebanho / mercado / vila / notificações / Genépedia / minigames |
| B | construir (R espelha, G grade, Ctrl+Z desfaz até 100 passos, botão direito cancela) |
| 0 / 1 / 2 / 3 | pausar / velocidade 1×, 2×, 4× |
| O | 📷 modo foto (F salva PNG) |
| Roda do mouse | zoom |
| M / Esc | som / fecha painel ou abre menu |

## Modos de jogo
- **Carreira**: moedas, missões, níveis, doenças e mortes.
- **Criativo**: tudo grátis e liberado. Partos na hora, sem mortes nem doenças.
- **Desafio da semana**: todo jogador recebe os mesmos fundadores e a mesma meta (seed da semana real). No fim, gera um código de resultado para comparar com amigos.

## O que tem
### Economia e mercado
- Moedas 🪙. Preço = base da raça × mercado do dia × qualidade × raridade × (1 − endogamia) × histórico/saúde/DNA × estação. Raça composta registrada vale ×1,3.
- **Mercado Global sem servidor** (seed da data real), com gráfico dos últimos 7 dias e ▲▼ no HUD.
- **Pedidos de compradores** (3 dias cada), **álbum** de raridades e marcas, XP e nível da fazenda (libera raças e prédios).
- **Construção custa moedas**: desmontar devolve 50%, desfazer devolve tudo.
- **Leilão** a cada 7 dias: arremate lotes ou leiloe 1 animal seu, com lances de NPCs. **Barco raro** (Texas Longhorn, Watusi) no 3º dia da semana. **Expedição** às 3 ilhas: gado selvagem, às vezes doente.
- **Venda para corte**: peso × kg × marmoreio. **Leite** diário com sala de ordenha (+60% com laticínio).

### Vida na fazenda
- Cada animal tem **nome, personalidade** (líder, fujona, dorminhoca, carinhosa, mandona, medrosa, comilona), **vínculo** de 0 a 5 ❤ (escovar, petisco, chamar; com 4 ❤ ele segue você), **função**, **acessórios** (sino, coleira, fita, brinco, manta e itens de evento), **marcas de nascença** raras, **histórico** e favorito.
- **Saúde**: comida no cocho (ração/feno), água no bebedouro, sal mineral, doenças (pneumonia, verminose, mastite, febre contagiosa), vacinas, quarentena, veterinária. Defeitos recessivos ocultos (ossos frágeis, imunidade fraca, coração fraco). Teste de DNA dá o selo "certificado".
- **Gestação** de 1 dia (ícone 💗 sobre a vaca). Parto difícil com musculatura dupla. Idade, velhice (focinho grisalho) e aposentadoria.
- **4 estações** de 7 dias: pelagem de inverno, zebuínos rendem mais no verão e raças de frio no inverno, albinos sofrem no sol.
- **Clima**: tempestade anunciada na véspera derruba cercas, geada, lama, arco-íris (3× mutação no dia).
- **Exposição de gado** a cada 28 dias, troféus e 13 **missões** (5 de tutorial).

### Genética
- Diploide, port de `Genome.lua`/`BreedPools.lua`/`HerdCore.lua`, mais os genes novos: resistência, marmoreio, espessura do chifre, cinza zebuíno e 3 defeitos.
- **16 raças** (Holandesa, Angus, Hereford, Jersey, Highland, Nelore, Dexter, Gir, Charolês, Simental, Brahman, Belted Galloway, Azul Belga, Wagyu, Texas Longhorn, Watusi) e gado selvagem.
- **Previsão de cruza**: Punnett exato com DNA. O laboratório libera previsão detalhada e ver portadores.
- **Laboratório**: DNA barato, banco de sêmen (coletar, comprar o touro famoso do dia, vender doses, inseminar), transferência de embrião (barrigas de aluguel) e clonagem.
- **Raça composta**: estabilize uma linhagem mestiça por 5 gerações e registre com seu nome.
- **Genépedia**: genes começam desconhecidos e são descobertos ao nascer ou com DNA.
- **Árvore genealógica visual**, **comparador** e **código do animal** (`VA1.…`) para mandar uma cópia a um amigo, sem servidor.

### Outros
- **Vila** com 4 NPCs (amizade dá desconto) e projetos da prefeitura (ponte, feira, estrada, escola).
- **Minigames**: rodeio, ordenha e pescaria.
- **Notificações**, minimapa, HUD com missão e pedido fixados, velocidade do tempo, modo foto.
- **Fazendeiro personalizável**, música procedural (muda com hora, estação e clima), acessibilidade (tamanho de texto e interface, modo daltônico, sem partículas, relâmpagos suaves).
- **Online opcional** (desligado por padrão): mercado entre jogadores e ranking semanal via Supabase. Veja `docs/online-setup.md`.
- Pixel art 100% procedural, sem nenhum arquivo de imagem.

## Estrutura
```
index.html          página do jogo
css/style.css       visual dos painéis
lib/phaser.min.js   Phaser 3.80.1 (cópia local)
js/genome.js        genética + pools das 16 raças e do gado selvagem
js/herd.js          rebanho: concepção, parto, cruza, DNA, descarte
js/economy.js       moedas, preço, Mercado Global, pedidos, álbum, XP
js/life.js          individualidade, saúde, doenças, leite, carne, estações, tick diário
js/goals.js         missões, níveis, exposição, raça composta, leilão, barco raro, expedição, vila, laboratório, Genépedia, desafio, código do animal
js/art.js           pixel art (vacas, acessórios, cachorro, fazendeiro, chão, cercas, prédios, ícones)
js/bovine.js        retrato de bovinos em pixel art detalhada: estilo, perfis de raça, anatomia, render
js/world.js         mapa, catálogo (custos e níveis), colisão, A*, abrigo, pastos
js/audio.js         sons e música procedural (WebAudio)
js/ui.js            HUD e painéis base (ficha, rebanho, feira, curral, mercado, menu)
js/ui-extra.js      painéis da fase 2 + minimapa
js/core.js          helpers comuns (VAU)
js/save.js          save/load, migração v1→v3, modos de jogo, acessibilidade      ┐
js/cowAI.js         IA das vacas, personalidades, laço, ir até destino            │ mixins da
js/input.js         teclado, mouse, interações                                    │ cena Main
js/build.js         construção com custo e desfazer                               │
js/farmlife.js      dia a dia: partos, tick diário, eventos, cachorro, foto       │
js/api.js           API que a UI chama                                            ┘
js/game.js          cenas Phaser (Main + Overlay: dia/noite, clima, arco-íris)
js/touch.js         joystick e botões de toque
js/online.js        cliente Supabase opcional
tests/run-tests.js  testes de regras: node tests/run-tests.js
docs/online-setup.md
dev/preview.html    galeria de teste da arte (precisa de servidor local)
dev/galeria.html    galeria de validação dos bovinos (abre direto, sem servidor)
```

## Testar
- Regras: `node tests/run-tests.js` (20 testes).
- No navegador: `python -m http.server 8765` na pasta e abra http://127.0.0.1:8765 (o Playwright não abre file://).

## Retrato de bovinos (`js/bovine.js`)
A ficha da vaca mostra um retrato desenhado por um renderizador próprio, com a Nelore de `dev/ref-nelore.png` como padrão de acabamento.
- **STYLE**: luz direcional, 5 tons por cor (sombra fria, luz quente), contorno de 1 px e contorno de profundidade, clusters orgânicos.
- **PROFILES**: perfil anatômico por raça (proporções, cabeça, orelha, garupa, dobras). Para criar uma raça nova, basta adicionar um perfil.
- **anatomy()**: mistura os perfis pela pureza (herdada a cada cruza, então o mestiço sai intermediário), aplica os genes de `Genome.phenotype` (cor, padrão, chifre, corcova, barbela, orelha, músculo, tamanho) e uma variação individual determinística pela semente do animal.
- **render()**: primitivas 2,5D com campo de altura, desenhadas em camadas (pernas do lado de lá, rabo, orelha e chifre de lá, corpo e cabeça, orelha e chifre de cá), mais olho, narinas, dobras e acessórios.
- Galeria: abra `dev/galeria.html`. Ela mostra as 8 vacas obrigatórias, touros, indivíduos da mesma raça, F1/F2, as 16 raças, mutações, bezerros e acessórios.

## Publicar
É um site estático: suba a pasta inteira para GitHub Pages, itch.io (HTML5) ou Netlify.

# Atlas Endócrino 3D

Simulação 3D interativa do **sistema endócrino e controle hormonal** — Grupo 7, Capítulo 16, Parte B.
Feita por **Matheus Luiz Carvalho Proença Trombetta** ([@matheus-jim-milton](https://github.com/matheus-jim-milton)) e **Felipe Esperança Felicetti** ([@baryonyx3310](https://github.com/baryonyx3310)).

## O que tem

1. **Conceito** — hormônio, glândulas endócrinas, exócrinas e mistas, as três famílias químicas.
2. **Eixo hipotálamo-hipófise** — neuro-hipófise (oxitocina, ADH) e adeno-hipófise (GH, TSH, ACTH, FSH, LH, prolactina).
3. **Glândulas** — corpo humano 3D com as glândulas no lugar anatômico, anatomia feminina e masculina.
4. **Hormônios** — 21 moléculas 3D (ball-and-stick, cores CPK) com fórmula, classe e mecanismo de ação.
5. **Célula** — receptor de membrana (insulina) e receptor intracelular (cortisol) animados.
6. **Feedback** — simulador de retroalimentação negativa (glicemia, tireoide, cálcio) e positiva (parto).
7. **Distúrbios** — diabetes tipos 1 e 2, hipo e hipertireoidismo, gigantismo, acromegalia, nanismo hipofisário.
8. **Quiz** — 5 perguntas para a turma.

Também tem modo apresentação, tela cheia e referências em ABNT.

## Como abrir

É um site estático (HTML, CSS e JavaScript puros, sem build). Precisa de internet: o Three.js, o GSAP, as fontes e os modelos anatômicos vêm de CDN.

- **Online:** publique a pasta em qualquer hospedagem estática (Vercel, Netlify, GitHub Pages).
- **Local:** rode um servidor simples na pasta e abra `http://localhost:8000`:

  ```bash
  python3 -m http.server 8000
  ```

Sem internet ou sem WebGL, o site oferece a versão 2D em `v1-atlas-2d/`, que funciona offline.

## Licença

O código deste projeto (HTML, CSS e JavaScript) é distribuído sob a **GNU Lesser General Public License v3.0** (LGPL-3.0). O texto da LGPL está em [`COPYING.LESSER`](COPYING.LESSER); como a LGPL complementa a GPL, o texto da GPL v3 está em [`COPYING`](COPYING).

Copyright © 2026 Matheus Luiz Carvalho Proença Trombetta e Felipe Esperança Felicetti.

Os modelos anatômicos não fazem parte deste repositório: são carregados das fontes originais quando o site abre e mantêm as próprias licenças, listadas abaixo.

## Créditos e licenças dos modelos

- **Corpo humano:** [MakeHuman](https://github.com/makehumancommunity/makehuman), malha base hm08 e alvos oficiais — licença CC0. Carregado em tempo de execução.
- **Órgãos e vasos:** BodyParts3D, Copyright © 2008 Life Science Integrated Database Center, licenciado sob [CC BY-SA 2.1 Japão](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). Arquivos STL da cópia [Kevin-Mattheus-Moerman/BodyParts3D](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D), carregados em tempo de execução.
- **Bibliotecas:** [Three.js](https://threejs.org) (MIT) e [GSAP](https://gsap.com).
- **Fonte:** Atkinson Hyperlegible Next (SIL Open Font License), via Google Fonts.

## Referências

- FAVARETTO, José Arnaldo. **Biologia**: unidade e diversidade, 2º ano. 1. ed. São Paulo: FTD, 2016.
- MAGALHÃES, Lana. Sistema endócrino. **Toda Matéria**, [s. d.]. Disponível em: https://www.todamateria.com.br/sistema-endocrino/.
- MOURA, Egberto G. de; MOURA, Carmen C. Pazos de. Regulação da síntese e secreção de tireotrofina. **Arquivos Brasileiros de Endocrinologia & Metabologia**, v. 48, n. 1, fev. 2004. DOI: 10.1590/S0004-27302004000100006.
- PACIENTES com diabetes contam com investimentos e cuidados no SUS. **Canal Saúde**, Rio de Janeiro: Fiocruz, 16 nov. 2020.

# Holofilter

Quatro projeções do rosto em cruz (pirâmide holográfica), com expressões naturais ou de desenho animado e estilos visuais em tempo real.

    npm install
    npm run dev

Abra http://localhost:3000. A câmera só funciona em `localhost` ou HTTPS.
Atalhos: ← → trocam a expressão, H oculta os controles.

No visual **Natural**, selecione uma expressão e ajuste a intensidade. Em zero, a imagem fica sem deformação. O filtro desloca os pixels do próprio rosto e não cria dentes nem abre uma boca fechada. Para usar os desenhos e adereços, escolha **Quadrinhos** ou outro visual.

- `lib/natural.ts` define os movimentos faciais a partir dos pontos do MediaPipe.
O visual **Intenso** amplia os movimentos das sete expressões. Feliz, Sorrindo, Bravo, Surpreso e Assustado também separam os lábios e usam uma textura de dentes gerada por IA (`public/sorriso.webp`). A abertura adicional diminui quando a boca já está aberta. Para um encaixe melhor, olhe de frente para a câmera e mantenha a boca relaxada.

- `lib/filters.ts`: lista de expressões e estilos (adicione novos aqui)
- `lib/draw.ts`: olhos, bocas e adereços desenhados
- `lib/shader.ts`: estilos visuais, distorções e recorte do fundo (WebGL2)
- `lib/engine.ts`: MediaPipe, renderização e composição das quatro cópias

## Uso sem internet

O WASM já é servido pelo app; os dois modelos vêm do servidor do Google. Para uso offline,
baixe-os para `public/models/` e defina `NEXT_PUBLIC_FACE_MODEL=/models/face_landmarker.task` e
`NEXT_PUBLIC_SEG_MODEL=/models/selfie_segmenter.tflite` em `.env.local`.
# holofilter

## Publicação

Cada push na branch `main` publica o site no GitHub Pages (`.github/workflows/pages.yml`).
No repositório, em Settings > Pages, a origem precisa ser "GitHub Actions".

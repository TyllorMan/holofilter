# Holofilter

Quatro projeções do rosto em cruz (pirâmide holográfica), com expressões de desenho animado e estilos visuais em tempo real.

    npm install
    npm run dev

Abra http://localhost:3000. A câmera só funciona em `localhost` ou HTTPS.
Atalhos: ← → trocam a expressão, H oculta os controles.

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

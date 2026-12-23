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

## Detecção de expressão

Selecione **Detecção** e ligue a câmera ou abra uma foto. O nome da expressão aparece no centro da projeção e no painel. O modo **Manual** recupera o filtro escolhido anteriormente.

O MediaPipe mede movimentos do rosto localmente. As regras de `lib/detection.ts` classificam expressões aparentes, sem determinar o que a pessoa sente. Na câmera, uma mudança precisa persistir por alguns instantes. Olhos fechados por cerca de um segundo ativam **Com sono**.

Nos dois modos, a música começa ao abrir uma foto ou ligar a câmera. Em **Manual**, os botões e as setas trocam a faixa junto com a expressão. Nenhuma usa a trilha neutra. Em **Detecção**, a música acompanha a expressão detectada e para quando o rosto desaparece. O controle de volume e a opção **Música de fundo** valem para ambos os modos. As 16 faixas instrumentais foram geradas com Sound e tocam em ciclos de 20 segundos.

Em **Detecção**, a cor das quatro projeções acompanha a expressão. Feliz usa azul-céu, Sorrindo usa turquesa, Triste usa violeta, Bravo usa vermelho, Surpreso usa dourado, Assustado usa verde e Com sono usa índigo. Neutro mantém a imagem original. Ajuste **Cor do filtro** ou leve o controle a zero para desligar a cor sem interromper a música.

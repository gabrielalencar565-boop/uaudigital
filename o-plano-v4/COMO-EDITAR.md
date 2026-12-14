# Método O Plano · landing (estrutura editorial) · como editar

## Pelo modo de edição (sem código)
- **No link do Claude:** clique em **✎ Editar página** (canto inferior esquerdo; só aparece para você).
- **Na sua hospedagem:** abra a página com `?editar` no fim do endereço.

Clique num texto para reescrever, numa imagem para trocar, e use as barras de tamanho, largura e posição
(valem só no tamanho de tela em que você ajustou: computador ou celular).
**Preço e link** muda parcelamento, preço, data, garantia e o link da Kiwify em toda a página.
Para guardar: **Salvar** (no link do Claude) ou **Baixar edicoes.js** e trocar o arquivo da pasta.

## Seções (comentários no `index.html`)
1. Capa · 2. A verdade · 3. Dor · faixas cruzadas · 4. A virada (bento) · 5. O que você vai sair sabendo ·
6. Cronograma · 7. Bônus · 8. Investimento · 9. Feedbacks · 10. Quem somos · 11. FAQ + rodapé

## Arquivos
| Arquivo | O que tem |
| --- | --- |
| `index.html` | Os textos |
| `script.js` | Bloco `CONFIG`: link da Kiwify, preços, data, garantia, vídeo |
| `edicoes.js` | O que foi mudado no modo de edição |
| `img/` | Imagens (troque mantendo o mesmo nome) |

Imagens principais: `logo-oplano.webp` (logo para fundo escuro; há também `logo-oplano-escuro.webp` para fundo claro),
`capa-pessoas.webp` / `capa-pessoas-mobile.webp` (fundo transparente), `bonus-*.webp` (3:4),
`gabriel.webp`, `bruna.webp`, `gabriel-time.webp`, `dor-*.webp` (fotos de bastidores em P&B),
`depoimento-1..4.webp` (prints 9:16 de depoimentos **reais**), `og-o-plano.jpg` (1200×630).

**Pixel da Meta:** cole no `<head>`, onde diz "COLE O PIXEL DA META AQUI".
**Faltam:** preços, link da Kiwify, tempo de acesso, formas de pagamento e os prints de depoimentos (procure por `[`).

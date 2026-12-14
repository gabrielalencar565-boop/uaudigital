# Método O Plano · landing minimalista · como editar

## Pelo modo de edição (sem código)
- **No link do Claude:** clique em **✎ Editar página** (canto inferior esquerdo; só aparece para você).
- **Na sua hospedagem:** abra a página com `?editar` no fim do endereço (ex.: `seusite.com.br/?editar`).

Clique em um texto para reescrever, numa imagem para trocar, e use as barras de tamanho, largura e posição.
O botão **Preço e link** muda parcelamento, preço, data, garantia e o link da Kiwify em toda a página.
Para guardar: **Salvar** (no link do Claude) ou **Baixar edicoes.js** e trocar o arquivo da pasta (na hospedagem).

## Pelos arquivos
| Arquivo | O que tem |
| --- | --- |
| `index.html` | Os textos (Ctrl+F para achar uma frase) |
| `script.js` | Bloco `CONFIG` no início: link da Kiwify, preços, data, garantia, vídeo |
| `edicoes.js` | O que foi mudado no modo de edição |
| `img/` | Imagens: troque mantendo o mesmo nome |
| `style.css` | Cores e layout |

Imagens: `logo-oplano.webp`, `capa-pessoas.webp` / `capa-pessoas-mobile.webp` (fundo transparente),
`bonus-briefing.webp`, `bonus-guia.webp`, `bonus-precificacao.webp`, `bonus-plataforma.webp` (3:4),
`gabriel.webp`, `bruna.webp`, `ayrton.webp` (4:5), `og-o-plano.jpg` (1200×630, prévia do link).

**Pixel da Meta:** cole no `<head>` do `index.html`, onde diz "COLE O PIXEL DA META AQUI".
**Depoimentos:** há um bloco pronto (comentado) no `index.html`; use só depoimentos reais.
**Faltam:** preços, link da Kiwify, tempo de acesso e formas de pagamento (procure por `[`).

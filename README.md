# QR Livre

Gerador de QR code grátis e open source, que roda inteiro no navegador. Sem cadastro, sem marca d'água e sem prazo de validade.

No ar em **<https://efer.online/projeto/qr-livre/>**.

## Por que existe

Boa parte dos geradores "grátis" entrega um QR dinâmico: o QR aponta para o servidor da empresa, que redireciona para o seu link. Quando o teste acaba ou o limite de leituras estoura, o QR impresso para de funcionar. Outros cobram para liberar SVG, PDF, logo ou geração em lote.

O QR Livre grava o conteúdo dentro do próprio QR (QR estático). Não há servidor no meio, então não há o que desligar, nem dado de ninguém guardado.

## O que faz

**14 tipos de conteúdo**

| Tipo | O que vai no QR |
| --- | --- |
| Link | URL, com campos UTM opcionais |
| Pix | BR Code estático do Banco Central (chave, nome, cidade, valor, descrição, identificador e CRC16) |
| WhatsApp | `https://wa.me/<número>?text=<mensagem>` |
| Wi-Fi | `WIFI:T:<segurança>;S:<rede>;P:<senha>;H:<oculta>;;` com escape |
| Contato | vCard 3.0 completo ou MeCard (QR menor) |
| Telefone | `tel:+55...` |
| SMS | `SMSTO:<número>:<mensagem>` |
| E-mail | `mailto:` com assunto, corpo e cópia |
| Texto | texto livre em UTF-8 |
| Localização | link do Google Maps por endereço ou `geo:lat,long` |
| Evento | `VEVENT` com hora ou dia inteiro |
| Rede social | perfil de Instagram, TikTok, YouTube, LinkedIn, X, Facebook, Threads, Bluesky, Telegram, GitHub, Twitch e Pinterest |
| Avaliação | link de avaliação do Google pelo Place ID |
| Cripto | URI de Bitcoin, Ethereum, Solana, Litecoin, Dogecoin e Bitcoin Cash |

**Visual**

- 10 formatos de ponto, 7 molduras de olho e 7 centros de olho, com cor própria para os olhos.
- Cor sólida, gradiente linear (com ângulo) ou radial; fundo colorido ou transparente.
- Logo enviado ou ícone pronto, com tamanho, espaço, formato, fundo e remoção dos pontos atrás dele.
- 6 molduras com texto de chamada ("ESCANEIE AQUI", "PAGUE COM PIX" e o que quiser).
- 12 modelos prontos e estilos salvos no próprio navegador.
- Nível de correção (L, M, Q, H) e margem ajustáveis.

**Conferência de leitura.** A cada mudança, a página desenha o QR com o visual escolhido e tenta ler de volta de dois jeitos: amostrando os módulos e passando pela correção Reed-Solomon (mostra quanto da correção ainda sobra) e com o leitor completo, que acha o QR na imagem sozinho. Logo grande, pouco contraste, cores invertidas e olhos estilizados demais aparecem antes da impressão.

**Exportação.** PNG (até 4096 px), SVG, JPG, PDF A4 com a largura em centímetros, e cópia direto para a área de transferência.

**Leitor.** Lê QR de foto, print, imagem colada ou câmera. Para Pix, mostra recebedor, cidade, chave e valor, e confere o CRC: se alguém alterou o código, aparece o alerta.

**Lote.** Um conteúdo por linha (ou nome e conteúdo, colados de uma planilha ou de um CSV), tudo com o mesmo visual, num ZIP de PNG ou SVG.

## Sem dependências

Tudo foi escrito do zero, em JavaScript puro, sem biblioteca de terceiros e sem etapa de build:

| Arquivo | O que tem |
| --- | --- |
| `site/js/qr/spec.js` | tabelas da norma (blocos, alinhamento, formato, versão, máscaras) |
| `site/js/qr/rs.js` | aritmética em GF(256) e Reed-Solomon (codificação e correção com Berlekamp-Massey, Chien e Forney) |
| `site/js/qr/encoder.js` | codificador: modos numérico, alfanumérico e byte (UTF-8), versões 1 a 40, escolha de máscara por penalidade |
| `site/js/qr/decoder.js` | leitura de uma matriz de módulos, com correção de erros |
| `site/js/qr/locator.js` | leitor de imagem: binarização, padrões de localização, perspectiva pelo padrão de alinhamento, amostragem |
| `site/js/payloads.js` | os 14 tipos de conteúdo, Pix (BR Code e CRC16), validação de CPF e CNPJ |
| `site/js/render.js` | SVG com estilos de ponto, olhos, gradiente, logo e moldura |
| `site/js/files.js` | PNG, JPG, SVG, PDF e ZIP gerados no navegador |
| `site/js/check.js` | conferência de leitura |
| `site/js/app.js` | interface |

## Rodar localmente

Qualquer servidor de arquivos estáticos serve. Com Python:

```sh
python -m http.server 5178 --directory site
```

Abra `http://127.0.0.1:5178`. Os módulos ES precisam de HTTP; abrir o `index.html` direto do disco não funciona.

## Testes

Node 22 ou mais novo, sem instalar nada:

```sh
node --test "test/*.test.mjs"
```

Os testes cobrem as 40 versões e as 8 máscaras, os 4 níveis de correção, Reed-Solomon com erros aleatórios, o leitor com rotação, ruído, perspectiva, cores invertidas e pontos redondos, o exemplo oficial do manual do BR Code, CPF e CNPJ, Wi-Fi com escape, vCard, MeCard e eventos.

## Privacidade

- Gerar, ler, conferir e montar o ZIP roda no navegador. Nenhum conteúdo é enviado para servidor.
- A página tem Content-Security-Policy: scripts só do próprio site, conexões só com o próprio site e com a API pública do GitHub (para mostrar estrelas e forks do repositório).
- Sem analytics e sem cookies. O que fica salvo, no `localStorage` do navegador, é o visual escolhido, nunca o conteúdo.

## O que não faz, de propósito

QR editável depois de impresso e contagem de leituras. As duas coisas exigem um servidor no meio guardando quem leu e quando. Para medir uma campanha, use os campos UTM do tipo Link e o seu próprio analytics.

## Contribuir

Ideias de tipo novo, bugs e QR que não leu num celular específico são bem-vindos nas [issues](https://github.com/Efer-Eder/qr-livre/issues). Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE).

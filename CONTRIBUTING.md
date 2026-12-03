# Contribuindo

Obrigado pelo interesse. Algumas regras do projeto:

- **Sem dependências.** O codificador, o leitor e os formatos de arquivo são escritos no próprio repositório. Pull request que adiciona biblioteca de terceiros não entra.
- **Sem build.** O que está em `site/` é o que vai para o ar.
- **Nada sai do navegador.** Nenhuma funcionalidade pode enviar o conteúdo do QR para servidor.
- **Teste junto.** Tipo de conteúdo novo vem com teste em `test/payloads.test.mjs`. Mudança no codificador ou no leitor roda `npm test` e não pode diminuir a cobertura das 40 versões.
- **Texto em português do Brasil**, frases curtas, sem emoji.

## Como rodar

```sh
npm test
npm run dev
```

## Adicionar um tipo de conteúdo

1. Em `site/js/payloads.js`, adicione um objeto em `TYPES` com `id`, `label`, `icon`, `hint`, `fields` e `build(values)`.
2. `build` devolve o texto que vai no QR, ou lança `Error` com uma mensagem para quem preenche.
3. Se precisar de ícone novo, desenhe em `site/js/icons.js` (grade de 24, traço simples).
4. Escreva o teste do formato.

## Commits

Conventional Commits em inglês (`feat:`, `fix:`, `docs:`, `test:`).

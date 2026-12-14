This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Automação: recusar ligações e avisar por mensagem

O webhook em `app/api/webhook/route.ts` recusa automaticamente ligações
recebidas no número da API do WhatsApp Business e envia uma mensagem de
texto para quem ligou ("este número só aceita mensagens").

### Variáveis de ambiente (na Vercel)

- `VERIFY_TOKEN` — texto secreto inventado por você; o mesmo colado no painel da Meta.
- `WHATSAPP_TOKEN` — token de acesso permanente do app da Meta. Nunca commitar.
- `PHONE_NUMBER_ID` — identificação do número (opcional; se faltar, usa a do webhook).
- `META_APP_SECRET` — segredo do app (recomendado; valida a assinatura do webhook).
- `CALL_REJECT_MESSAGE` — texto enviado a quem ligou (opcional).

### Ligação no painel da Meta

1. Publicar este projeto na Vercel e pegar a URL pública.
2. No app da Meta (developers.facebook.com), em WhatsApp → Configuração,
   apontar o webhook para `https://SEU-DOMINIO/api/webhook` com o `VERIFY_TOKEN`.
3. Assinar o campo de webhook **`calls`** (e `messages`, se quiser).
4. Habilitar o recurso de chamadas (Calling) no número da API.
5. Testar ligando para o número: a ligação deve ser recusada e a mensagem chegar.

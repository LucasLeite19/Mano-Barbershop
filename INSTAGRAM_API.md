# Integração Oficial — Instagram Graph API (Meta) na Vercel

Este projeto já inclui a função serverless segura [api/instagram.js](api/instagram.js), que busca a foto de perfil e os **4 últimos posts** do `@manobarber_oficial` usando a **API Oficial da Meta** sem expor nenhum token no navegador.

---

## Pré-requisitos
1. A conta `@manobarber_oficial` precisa ser **Conta Profissional (Comercial ou Criador de Conteúdo)** no Instagram.
2. A conta do Instagram precisa estar vinculada a uma **Página do Facebook** da barbearia.

---

## Passo a Passo para Ativar na Vercel

1. Acesse [developers.facebook.com](https://developers.facebook.com/) e crie um aplicativo do tipo **Empresa (Business)** com o produto **Instagram Graph API**.
2. No **Graph API Explorer**, gere um token com as permissões:
   - `instagram_basic`
   - `pages_show_list`
   - `pages_read_engagement`
3. Converta o token de curta duração em **Token de Longa Duração** (60 dias) ou use um **System User Token** no Meta Business Manager (recomendado para não expirar).
4. Descubra o `INSTAGRAM_USER_ID` (ID numérico da conta comercial do Instagram ligada à página).
5. No painel da **Vercel** (`Project Settings → Environment Variables`), adicione as 2 variáveis abaixo (apenas no servidor, nunca no Git):
   - `INSTAGRAM_ACCESS_TOKEN` = *(seu token)*
   - `INSTAGRAM_USER_ID` = *(ID numérico da conta Instagram)*
6. Faça um **Redeploy** na Vercel.

Assim que as variáveis estiverem salvas, o bloco **Acompanhe no Instagram** no site passa a exibir automaticamente a foto de perfil, o número de seguidores e os **4 últimos posts reais** com clique direto para o Instagram (com cache de 15 minutos na borda da Vercel).

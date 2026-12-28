# MiwaHub

Site do estúdio, com sincronização entre computador, iPhone e Android.
Os dados ficam no seu Supabase; o GitHub guarda só o código do site.

## 1. Criar o banco (Supabase)

1. Crie uma conta e um projeto em https://supabase.com
2. Abra **SQL Editor**, cole tudo o que está em `banco.sql` e clique em **Run**.
3. Em **Authentication > Users**, clique em **Add user > Create new user**. Coloque seu e-mail e uma senha forte e deixe **Auto Confirm User** marcado. É com eles que você entra no site.
4. Em **Authentication > Sign In / Providers**, desligue **Allow new users to sign up**, para ninguém criar conta no seu projeto.

## 2. Preencher o config.js

No Supabase, clique em **Connect** (ou abra **Settings > API Keys**) e copie:

- **url**: o endereço do projeto, como `https://abcdefgh.supabase.co`
- **chave**: a *publishable key*, que começa com `sb_publishable_`

Essa chave pode ficar pública: sem o seu login ela não abre nada.
Nunca coloque no GitHub a chave *secret* nem a *service_role*.

## 3. Colocar no GitHub

1. Crie um repositório. No plano grátis do GitHub, ele precisa ser público para ter site.
2. **Add file > Upload files**: envie todos os arquivos desta pasta, soltos, e confirme em **Commit changes**.
3. **Settings > Pages**: em **Branch**, escolha `main` e `/ (root)` e salve.
4. Em alguns minutos o endereço aparece ali: `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`

Nunca envie um backup do MiwaHub para o repositório: ele tem dados de clientes.

## 4. Instalar

- **iPhone/iPad:** abra o endereço no Safari, toque em Compartilhar e em **Adicionar à Tela de Início**. Entre com seu e-mail e senha dentro do ícone.
- **Android:** abra no Chrome, menu ⋮, **Adicionar à tela inicial**.
- **Computador:** abra o endereço no navegador.

## 5. Atualizar o site depois

Envie os arquivos novos por cima dos antigos (**Add file > Upload files > Commit changes**).
**Não substitua o seu `config.js`**: é ele que liga o site ao seu banco. Se ele for trocado por um vazio, o site para de sincronizar até você preencher de novo, mas nada é apagado do banco.
Seus pedidos, boards, fotos e arquivos ficam no Supabase e não são tocados pela atualização.
Depois de atualizar, feche e abra o app no iPhone para ele pegar a versão nova.

## Bom saber

- No plano grátis, o Supabase pausa projetos parados por uma semana. Se acontecer, entre no painel dele e reative.
- O plano grátis guarda até 1 GB de arquivos, com no máximo 50 MB cada.
- O plano grátis não tem backup automático. Baixe um de vez em quando em **Configurações > Baixar backup completo**, e sempre antes de uma mudança grande.

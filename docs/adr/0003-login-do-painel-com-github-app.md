# Login do painel com GitHub App

O painel grava em `conteudo/` por commits na API do GitHub (ADR 0002), então precisa de um token de usuário com escrita no repositório. Usamos um GitHub App ("Minhas Aulas painel") em vez de um OAuth App: o token do App vale só para os repositórios onde ele está instalado (`minhas-aulas` e o de teste `minhas-aulas-teste`) e só com `Contents: read/write` e `Metadata: read`, e expira em 8 h, com refresh. Um token de OAuth App com escopo `repo` abriria todos os repositórios, públicos e privados, das contas do Levi e do Professor, e não expira. O preço é igual para os dois: o `client_secret` não pode ir para o navegador, então um Cloudflare Worker gratuito (`oauth/`) troca o `code` e faz o refresh, sem guardar nada. Quem pode editar continua sendo decidido pelo GitHub: o painel só entra se `GET /repos/{repo}` disser `permissions.push`.

## Opções consideradas

- OAuth App com escopo `repo`: mais simples de criar, mas o token alcança todos os repositórios do usuário e não expira.
- Fine-grained personal access token colado no painel: sem servidor de troca, mas o Professor teria de criar e renovar tokens à mão.
- Decap CMS ou similar: traz um editor pronto, mas não conhece os estados de Animação e Apostila nem a Fila, e pede o mesmo servidor de OAuth.

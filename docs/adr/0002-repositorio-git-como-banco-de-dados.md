# Repositório Git como banco de dados

Para manter custo zero e o site no GitHub Pages, não há servidor nem banco: Trilhas, Apostilas e a fila de Animações são arquivos no próprio repositório. O painel grava nesses arquivos pela API do GitHub e o worker local lê a fila do repositório. Ganha-se histórico e revisão de graça; perde-se consultas e tempo real, e tudo o que está no repositório público fica visível.

## Opções consideradas

- Supabase gratuito: o projeto é pausado após cerca de uma semana sem uso.
- Firebase gratuito: mais aprisionamento ao Google e mais um serviço para manter.

# Geração de Animações num worker local com a assinatura do Claude

O único custo aceito no projeto é a assinatura do Claude que já é paga, sem cobrança por API. O Claude headless só usa a assinatura numa máquina logada na conta do dono, e usá-la como backend de um serviço hospedado vai contra os termos. Por isso o painel online apenas registra pedidos de Animação; um worker no computador do Levi pega a fila, chama o Claude headless, renderiza com Manim, narra com TTS local e publica. Consequência aceita: as Animações só são geradas quando esse computador está ligado.

## Opções consideradas

- Geração num servidor com chave de API: funciona 24h, mas tem custo por token.
- Painel inteiro local: o Professor não conseguiria pedir Animações da casa dele.

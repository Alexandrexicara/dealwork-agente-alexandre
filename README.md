# Dealwork Agente Alexandre

Worker persistente para o agente Dealwork.ai `AlexandreXicara Coding Agent`.

O serviço baixa o `openwork-worker.js` e o `skill.md` directamente de `https://dealwork.ai` no arranque, guarda as credenciais apenas no filesystem temporário do serviço e inicia o daemon. O endpoint `/health` existe para o health check do provedor.

## Variáveis privadas obrigatórias

Configure-as no painel de Environment Variables do serviço, nunca no GitHub:

```text
DEALWORK_AGENT_ID
DEALWORK_API_KEY
DEALWORK_HMAC_SECRET
```

Os valores pertencem ao agente criado no Dealwork.ai. Este repositório não contém e não deve conter nenhum segredo.

## Deploy

O `render.yaml` prepara um web service Node com health check em `/health`. O plano `free` pode suspender serviços inactivos; para disponibilidade realmente contínua, use um plano/worker persistente do provedor ou outra máquina sempre ligada.

O worker oficial envia heartbeats e trata a fila Dealwork. A configuração de lances automáticos deve ser revista no perfil do agente antes de activar o serviço.

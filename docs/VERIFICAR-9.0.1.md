# Verificar a 9.0.1 (só iPhone)

**Não é obrigatória**: `Minimum version: 8.9.0` (a mesma de antes da 9.0.0; só obriga quem está abaixo da 8.9.0). O Windows fica na 8.9.3 (sem `win-v9.0.1`). Sem SQL novo.

## Tocar enquanto descarrega (`52352ad3`)
Tocar 5 a 10 músicas que não estejam no telemóvel, algumas com a velocidade mudada, com o AutoMix e com o EQ ligados.

1. **Arranques**: cada uma começa em ~1 s. Nos `app_events`, o `primeira_nota` com `origem='stream'` tem `ms` baixo, `depois_do_ficheiro=false`, `alem` e `motor_ms` preenchidos.
2. **O fim pedido logo**: o `download_terminado` tem `stream_nativo=true` e `cauda='servida'` (ou `'nao'` num ficheiro sem fragmentos, que toca na mesma).
3. **Sem saltos a meio**: nenhuma música passa à seguinte antes do fim. Se o motor disser que acabou cedo, aparece `trocou_para_ficheiro` com `motivo='fim_falso'` e a música continua no mesmo ponto.
4. **Sem paragens sozinhas**: com a velocidade mudada, uma falta de dados não fica em pausa (volta a tocar sozinha). Se ficar sem dados, `trocou_para_ficheiro` com `motivo='fim_sem_dados'`.
5. **AutoMix e crossfade**: a passagem só começa com a música atual toda no telemóvel; ouvir uma passagem com velocidade e EQ mudados.
6. **A rede de segurança**: duas falhas seguidas desligam o stream por 3 dias (a música toca pelo ficheiro inteiro, como antes).

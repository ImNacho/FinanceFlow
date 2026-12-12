# Correo entrante de FinanceFlow (reenvío de alertas bancarias)

Permite que cada usuario reenvíe desde Gmail u Outlook las alertas de su banco a
`pagos+<su-token>@<tu-dominio>`. FinanceFlow las lee y registra los movimientos aunque el
teléfono esté apagado.

## Opción A: Cloudflare Email Routing (gratis)

Requisitos: un dominio administrado en Cloudflare.

1. En Cloudflare › tu dominio › **Email › Email Routing**, actívalo (Cloudflare agrega los registros MX).
2. En **Settings**, activa **Subaddressing** para que `pagos+token@dominio` llegue a `pagos@dominio`.
3. Despliega el worker:
   ```bash
   cd infra/email-worker
   npm install
   # Edita FINANCEFLOW_URL en wrangler.toml
   npx wrangler secret put INBOUND_EMAIL_SECRET   # una cadena larga y aleatoria
   npx wrangler deploy
   ```
4. En **Email Routing › Routing rules**, crea la dirección `pagos@tu-dominio` con la acción
   **Send to a Worker** › `financeflow-email-inbound`.
5. En el servidor de FinanceFlow define:
   ```
   INBOUND_EMAIL_SECRET=<el mismo secreto>
   NEXT_PUBLIC_INBOUND_EMAIL_DOMAIN=tu-dominio
   NEXT_PUBLIC_INBOUND_EMAIL_LOCAL=pagos
   ```

## Opción B: Postmark Inbound

1. Crea un servidor en Postmark › **Inbound stream**.
2. Webhook: `https://<financeflow>/api/notifications/email-inbound?secret=<INBOUND_EMAIL_SECRET>`.
3. Usa tu dominio con MX hacia Postmark (o la dirección `...@inbound.postmarkapp.com`, que acepta `+token`).
4. Define las mismas variables del paso 5 de la opción A.

## Qué hace FinanceFlow con cada correo

- Lee el destinatario para saber de qué usuario es (`+token`). Si no hay token válido, lo ignora.
- Si el remitente es `forwarding-noreply@google.com`, envía al usuario el **código de confirmación
  de Gmail** para que pueda activar el reenvío sin salir de FinanceFlow.
- En los demás, busca el monto, el comercio y el banco (también por el dominio del remitente) y
  registra el movimiento. Un mismo correo reenviado dos veces no se duplica (se usa su Message-ID).
- No se guarda el correo completo ni se escribe su contenido en los logs.

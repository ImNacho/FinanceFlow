import PostalMime from 'postal-mime';

/**
 * Cloudflare Email Worker: recibe las alertas bancarias reenviadas a pagos+<token>@<tu-dominio>
 * y las entrega a FinanceFlow (/api/notifications/email-inbound).
 *
 * Variables: FINANCEFLOW_URL (wrangler.toml) y el secreto INBOUND_EMAIL_SECRET (wrangler secret put).
 * No guarda ni registra el contenido de los correos.
 */
export default {
  async email(message, env) {
    const parsed = await PostalMime.parse(message.raw);

    const response = await fetch(`${env.FINANCEFLOW_URL.replace(/\/$/, '')}/api/notifications/email-inbound`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-ff-inbound-secret': env.INBOUND_EMAIL_SECRET,
      },
      body: JSON.stringify({
        // Gmail conserva el remitente original al reenviar: sirve para identificar el banco
        from: parsed.from?.address ?? message.from,
        to: [message.to, ...(parsed.to ?? []).map((t) => t.address)],
        subject: parsed.subject ?? '',
        text: parsed.text ?? '',
        html: parsed.html ?? '',
        messageId: parsed.messageId ?? message.headers.get('message-id') ?? '',
      }),
    });

    // Error temporal de FinanceFlow: se lanza para que el servidor de correo reintente la entrega
    if (response.status >= 500) {
      throw new Error(`FinanceFlow respondió ${response.status}`);
    }
  },
};

import type { WhatsAppProviderType } from '@fitledger/shared';

export interface WhatsAppProviderConfig {
  provider: WhatsAppProviderType;
  phoneNumberId: string;
  accessToken: string;
  apiVersion: string;
}

export interface WhatsAppTemplateSendRequest {
  recipientPhone: string;
  templateName: string;
  languageCode: string;
  bodyParameters: string[];
}

export type WhatsAppSendResult =
  | {
      ok: true;
      providerMessageId: string;
      rawResponse: Record<string, unknown>;
    }
  | {
      ok: false;
      retryable: boolean;
      errorCode: string;
      errorMessage: string;
      rawResponse?: Record<string, unknown>;
    };

export interface WhatsAppProvider {
  readonly providerType: WhatsAppProviderType;
  sendTemplateMessage(
    config: WhatsAppProviderConfig,
    request: WhatsAppTemplateSendRequest,
  ): Promise<WhatsAppSendResult>;
}

function toMetaPhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export class MetaCloudWhatsAppProvider implements WhatsAppProvider {
  readonly providerType: WhatsAppProviderType = 'META_CLOUD_API';

  async sendTemplateMessage(
    config: WhatsAppProviderConfig,
    request: WhatsAppTemplateSendRequest,
  ): Promise<WhatsAppSendResult> {
    const endpoint = `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(config.phoneNumberId)}/messages`;
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toMetaPhoneDigits(request.recipientPhone),
      type: 'template',
      template: {
        name: request.templateName,
        language: { code: request.languageCode },
        components: [
          {
            type: 'body',
            parameters: request.bodyParameters.map((text) => ({
              type: 'text',
              text,
            })),
          },
        ],
      },
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });

      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;

      if (!response.ok) {
        const metaError = (body.error ?? {}) as Record<string, unknown>;
        const code = String(metaError.code ?? response.status);
        const message = String(
          metaError.message ?? `WhatsApp Cloud API returned HTTP ${response.status}`,
        );
        const retryable = response.status === 429 || response.status >= 500;
        return {
          ok: false,
          retryable,
          errorCode: code,
          errorMessage: message,
          rawResponse: body,
        };
      }

      const messages = Array.isArray(body.messages)
        ? (body.messages as Array<{ id?: string }>)
        : [];
      const providerMessageId = messages[0]?.id ?? '';

      return {
        ok: true,
        providerMessageId,
        rawResponse: body,
      };
    } catch (err) {
      return {
        ok: false,
        retryable: true,
        errorCode: 'NETWORK_ERROR',
        errorMessage: err instanceof Error ? err.message : 'Network error calling WhatsApp API',
      };
    }
  }
}

const providerRegistry = new Map<WhatsAppProviderType, WhatsAppProvider>([
  ['META_CLOUD_API', new MetaCloudWhatsAppProvider()],
]);

export function registerWhatsAppProvider(provider: WhatsAppProvider): void {
  providerRegistry.set(provider.providerType, provider);
}

export function getWhatsAppProvider(providerType: WhatsAppProviderType): WhatsAppProvider {
  const provider = providerRegistry.get(providerType);
  if (!provider) {
    throw new Error(`Unsupported WhatsApp provider: ${providerType}`);
  }
  return provider;
}

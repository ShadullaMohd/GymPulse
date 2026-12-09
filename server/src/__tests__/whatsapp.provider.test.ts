import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getWhatsAppProvider,
  MetaCloudWhatsAppProvider,
  registerWhatsAppProvider,
  type WhatsAppProvider,
} from '../modules/whatsapp/whatsapp.provider.js';

describe('whatsapp.provider unit tests', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    // Restore default Meta Cloud provider so sibling suites aren't affected if shared
    registerWhatsAppProvider(new MetaCloudWhatsAppProvider());
  });

  describe('MetaCloudWhatsAppProvider', () => {
    const provider = new MetaCloudWhatsAppProvider();
    const config = {
      provider: 'META_CLOUD_API' as const,
      phoneNumberId: '100200300/400',
      accessToken: 'secret-token',
      apiVersion: 'v21.0',
    };
    const request = {
      recipientPhone: '+91 98765-43210',
      templateName: 'membership_expiry_reminder',
      languageCode: 'en_IN',
      bodyParameters: ['Aarav', 'Iron Forge', '17/06/2026'],
    };

    it('sends Meta template payload with stripped digits, encoded phoneNumberId, and returns message id', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            messaging_product: 'whatsapp',
            messages: [{ id: 'wamid.abc123' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const result = await provider.sendTemplateMessage(config, request);

      expect(fetchMock).toHaveBeenCalledWith(
        'https://graph.facebook.com/v21.0/100200300%2F400/messages',
        expect.objectContaining({
          method: 'POST',
          headers: {
            Authorization: 'Bearer secret-token',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: '919876543210',
            type: 'template',
            template: {
              name: 'membership_expiry_reminder',
              language: { code: 'en_IN' },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: 'Aarav' },
                    { type: 'text', text: 'Iron Forge' },
                    { type: 'text', text: '17/06/2026' },
                  ],
                },
              ],
            },
          }),
        }),
      );
      expect(result).toEqual({
        ok: true,
        providerMessageId: 'wamid.abc123',
        rawResponse: {
          messaging_product: 'whatsapp',
          messages: [{ id: 'wamid.abc123' }],
        },
      });
    });

    it('returns empty string providerMessageId when HTTP 200 omits messages array', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'accepted' }), { status: 200 }),
      ) as unknown as typeof fetch;

      const result = await provider.sendTemplateMessage(config, request);

      expect(result).toEqual({
        ok: true,
        providerMessageId: '',
        rawResponse: { status: 'accepted' },
      });
    });

    it.each([
      { status: 429, body: { error: { code: 130429, message: 'Throughput limit hit' } }, retryable: true, expectedCode: '130429', expectedMsg: 'Throughput limit hit' },
      { status: 503, body: { error: { message: 'Temporary Meta outage' } }, retryable: true, expectedCode: '503', expectedMsg: 'Temporary Meta outage' },
      { status: 500, body: {}, retryable: true, expectedCode: '500', expectedMsg: 'WhatsApp Cloud API returned HTTP 500' },
      { status: 400, body: { error: { code: 132001, message: 'Template does not exist' } }, retryable: false, expectedCode: '132001', expectedMsg: 'Template does not exist' },
    ])(
      'maps non-OK HTTP $status response into retryable=$retryable result',
      async ({ status, body, retryable, expectedCode, expectedMsg }) => {
        globalThis.fetch = vi.fn().mockResolvedValue(
          new Response(JSON.stringify(body), { status }),
        ) as unknown as typeof fetch;

        const result = await provider.sendTemplateMessage(config, request);

        expect(result).toEqual({
          ok: false,
          retryable,
          errorCode: expectedCode,
          errorMessage: expectedMsg,
          rawResponse: body,
        });
      },
    );

    it('handles non-JSON HTTP error response gracefully via catch fallback', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response('<html>Bad Gateway</html>', { status: 502 }),
      ) as unknown as typeof fetch;

      const result = await provider.sendTemplateMessage(config, request);

      expect(result).toEqual({
        ok: false,
        retryable: true,
        errorCode: '502',
        errorMessage: 'WhatsApp Cloud API returned HTTP 502',
        rawResponse: {},
      });
    });

    it('returns retryable NETWORK_ERROR for Error and non-Error fetch rejections', async () => {
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('ETIMEDOUT')) as unknown as typeof fetch;
      await expect(provider.sendTemplateMessage(config, request)).resolves.toEqual({
        ok: false,
        retryable: true,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'ETIMEDOUT',
      });

      globalThis.fetch = vi.fn().mockRejectedValue('socket aborted') as unknown as typeof fetch;
      await expect(provider.sendTemplateMessage(config, request)).resolves.toEqual({
        ok: false,
        retryable: true,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Network error calling WhatsApp API',
      });
    });
  });

  describe('provider registry', () => {
    it('allows registering a custom provider override and throws on unsupported provider types', () => {
      const customProvider: WhatsAppProvider = {
        providerType: 'META_CLOUD_API',
        sendTemplateMessage: vi.fn(),
      };
      registerWhatsAppProvider(customProvider);
      expect(getWhatsAppProvider('META_CLOUD_API')).toBe(customProvider);

      expect(() => getWhatsAppProvider('TWILIO' as never)).toThrow(
        'Unsupported WhatsApp provider: TWILIO',
      );
    });
  });
});

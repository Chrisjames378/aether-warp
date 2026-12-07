import net from 'node:net';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const norm = ip.toLowerCase();
  if (norm === '::' || norm === '::1') return true;
  if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // Unique local fc00::/7
  if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  const mappedIdx = norm.lastIndexOf('::ffff:');
  if (mappedIdx !== -1) {
    const tail = norm.slice(mappedIdx + 7);
    if (net.isIPv4(tail)) {
      return isPrivateOrReservedIpv4(tail);
    }
  }
  return false;
}

/**
 * Validates that an outbound webhook URL uses http/https and targets a public host
 * rather than loopback, RFC1918 private subnets, or link-local/metadata addresses.
 */
export function isAllowedPublicWebhookUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (!hostname) return false;
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return false;
    }

    const ipType = net.isIP(hostname);
    if (ipType === 4) {
      return !isPrivateOrReservedIpv4(hostname);
    }
    if (ipType === 6) {
      return !isPrivateOrReservedIpv6(hostname);
    }

    return hostname.includes('.');
  } catch {
    return false;
  }
}

export interface WebhookChannelResult {
  channel: 'termux' | 'discord' | 'slack';
  configured: boolean;
  delivered: boolean;
  reason?: string;
}

export async function dispatchMultiChannelWebhooks(params: {
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  targetSystem: string;
  warpFactor: number;
  progress: number;
  dailySpendUsd: number;
  dailySpendNzd: number;
  milestonePct?: number;
}): Promise<WebhookChannelResult[]> {
  const results: WebhookChannelResult[] = [];
  const severityEmoji =
    params.severity === 'critical' ? '🚨' : params.severity === 'warning' ? '⚠️' : '🛸';

  // 1. Termux / Generic Webhook
  const termuxUrl = process.env.TERMUX_WEBHOOK_URL?.trim();
  if (!termuxUrl) {
    results.push({ channel: 'termux', configured: false, delivered: false, reason: 'Unset' });
  } else if (!isAllowedPublicWebhookUrl(termuxUrl)) {
    results.push({
      channel: 'termux',
      configured: true,
      delivered: false,
      reason: 'Blocked unsafe or private webhook target host.',
    });
  } else {
    try {
      const secret = process.env.TERMUX_WEBHOOK_SECRET?.trim() || '';
      const res = await fetch(termuxUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(secret
            ? { Authorization: `Bearer ${secret}`, 'X-Warp-Secret': secret }
            : {}),
        },
        body: JSON.stringify({
          source: 'AETHER-WARP',
          severity: params.severity,
          title: params.title,
          message: params.message,
          targetSystem: params.targetSystem,
          warpFactor: params.warpFactor,
          progress: params.progress,
          milestone: params.milestonePct ?? null,
          spend_usd: params.dailySpendUsd,
          spend_nzd: params.dailySpendNzd,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(5000),
      });
      results.push({
        channel: 'termux',
        configured: true,
        delivered: res.ok,
        reason: res.ok ? undefined : `HTTP ${res.status}`,
      });
    } catch (err) {
      results.push({
        channel: 'termux',
        configured: true,
        delivered: false,
        reason: err instanceof Error ? err.message : 'Request failed',
      });
    }
  }

  // 2. Discord Webhook
  const discordUrl = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!discordUrl) {
    results.push({ channel: 'discord', configured: false, delivered: false, reason: 'Unset' });
  } else if (!isAllowedPublicWebhookUrl(discordUrl)) {
    results.push({
      channel: 'discord',
      configured: true,
      delivered: false,
      reason: 'Blocked unsafe or private Discord webhook URL.',
    });
  } else {
    try {
      const color =
        params.severity === 'critical'
          ? 0xf43f5e
          : params.severity === 'warning'
            ? 0xf59e0b
            : 0x06b6d4;
      const res = await fetch(discordUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'AETHER-WARP Telemetry',
          embeds: [
            {
              title: `${severityEmoji} ${params.title}`,
              description: params.message.slice(0, 1800),
              color,
              fields: [
                { name: 'Target', value: params.targetSystem, inline: true },
                { name: 'Warp', value: `${params.warpFactor.toFixed(1)}c`, inline: true },
                { name: 'R&D Progress', value: `${params.progress.toFixed(1)}%`, inline: true },
              ],
              timestamp: new Date().toISOString(),
            },
          ],
        }),
        signal: AbortSignal.timeout(5000),
      });
      results.push({
        channel: 'discord',
        configured: true,
        delivered: res.ok,
        reason: res.ok ? undefined : `HTTP ${res.status}`,
      });
    } catch (err) {
      results.push({
        channel: 'discord',
        configured: true,
        delivered: false,
        reason: err instanceof Error ? err.message : 'Discord failed',
      });
    }
  }

  // 3. Slack Webhook
  const slackUrl = process.env.SLACK_WEBHOOK_URL?.trim();
  if (!slackUrl) {
    results.push({ channel: 'slack', configured: false, delivered: false, reason: 'Unset' });
  } else if (!isAllowedPublicWebhookUrl(slackUrl)) {
    results.push({
      channel: 'slack',
      configured: true,
      delivered: false,
      reason: 'Blocked unsafe or private Slack webhook URL.',
    });
  } else {
    try {
      const res = await fetch(slackUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${severityEmoji} *${params.title}*\n${params.message}\n_Target: ${params.targetSystem} @ ${params.warpFactor.toFixed(1)}c · Progress ${params.progress.toFixed(1)}%_`,
        }),
        signal: AbortSignal.timeout(5000),
      });
      results.push({
        channel: 'slack',
        configured: true,
        delivered: res.ok,
        reason: res.ok ? undefined : `HTTP ${res.status}`,
      });
    } catch (err) {
      results.push({
        channel: 'slack',
        configured: true,
        delivered: false,
        reason: err instanceof Error ? err.message : 'Slack failed',
      });
    }
  }

  return results;
}

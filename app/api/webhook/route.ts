import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

// Automação: recusar ligações do WhatsApp e avisar por mensagem.
//
// Fluxo (WhatsApp Business Calling API, direto na Meta):
// 1. Alguém liga para o número da API.
// 2. A Meta manda um webhook no campo "calls" (evento "connect").
// 3. Este webhook recusa a chamada (action: "reject").
// 4. E envia uma mensagem de texto para quem ligou.
//
// Variáveis de ambiente (configurar na Vercel, nunca no código):
// - VERIFY_TOKEN: texto secreto inventado por você, o mesmo colado no painel da Meta.
// - WHATSAPP_TOKEN: token de acesso permanente do app da Meta.
// - PHONE_NUMBER_ID: identificação do número (opcional; se faltar, usa a do webhook).
// - META_APP_SECRET: segredo do app (opcional, recomendado; valida a assinatura).
// - CALL_REJECT_MESSAGE: texto enviado (opcional; tem um padrão abaixo).
// - GRAPH_VERSION: versão da Graph API (opcional; padrão v23.0).

const GRAPH_VERSION = process.env.GRAPH_VERSION || 'v23.0';
const REJECT_MESSAGE =
  process.env.CALL_REJECT_MESSAGE ||
  'Olá! Este número não atende ligações pelo WhatsApp, só aceita mensagens. Pode escrever por aqui que respondemos. Se quiser ligar, ligue fora do WhatsApp, pela ligação normal do telefone. Obrigado!';

// Evita recusar/avisar duas vezes se a Meta reenviar o mesmo webhook.
const handledCalls = new Set<string>();

function graphUrl(path: string) {
  const base = process.env.GRAPH_BASE_URL || 'https://graph.facebook.com';
  return `${base}/${GRAPH_VERSION}/${path}`;
}

async function graphPost(path: string, payload: unknown) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) throw new Error('WHATSAPP_TOKEN não configurado');
  const res = await fetch(graphUrl(path), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Graph API ${res.status} em ${path}: ${detail.slice(0, 300)}`);
  }
  return res.json().catch(() => ({}));
}

function validSignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.META_APP_SECRET;
  if (!secret) return true; // sem segredo configurado, não bloqueia
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const given = header.slice('sha256='.length);
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && token === process.env.VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

type WhatsAppCall = {
  id?: string;
  from?: string;
  to?: string;
  event?: string;
  direction?: string;
};

async function handleCall(call: WhatsAppCall, phoneNumberId: string) {
  // Só interessa ligação recebida (usuário ligando para a empresa).
  const isIncoming =
    call.event === 'connect' &&
    (call.direction === 'USER_INITIATED' || !call.direction);
  if (!isIncoming || !call.id) return;
  if (handledCalls.has(call.id)) return;
  handledCalls.add(call.id);
  if (handledCalls.size > 500) handledCalls.clear();

  // 1) Recusa a ligação.
  await graphPost(`${phoneNumberId}/calls`, {
    messaging_product: 'whatsapp',
    call_id: call.id,
    action: 'reject',
  });

  // 2) Avisa quem ligou, por mensagem.
  if (call.from) {
    await graphPost(`${phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: call.from,
      type: 'text',
      text: { body: REJECT_MESSAGE },
    });
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (!validSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'assinatura inválida' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ status: 'ok' }, { status: 200 });
  }

  try {
    const entries = (body as { entry?: unknown[] })?.entry ?? [];
    for (const entry of entries as Array<Record<string, unknown>>) {
      const changes = (entry?.changes ?? []) as Array<Record<string, unknown>>;
      for (const change of changes) {
        if (change?.field !== 'calls') continue;
        const value = (change?.value ?? {}) as Record<string, unknown>;
        const metadata = (value?.metadata ?? {}) as Record<string, unknown>;
        const phoneNumberId =
          process.env.PHONE_NUMBER_ID || String(metadata?.phone_number_id ?? '');
        if (!phoneNumberId) continue;
        const calls = (value?.calls ?? []) as WhatsAppCall[];
        for (const call of calls) {
          await handleCall(call, phoneNumberId);
        }
      }
    }
  } catch (error) {
    // Responde 200 mesmo em erro para a Meta não ficar reenviando sem parar;
    // o erro fica no log da Vercel para diagnóstico.
    console.error('Erro ao recusar ligação:', error);
  }

  return NextResponse.json({ status: 'ok' }, { status: 200 });
}

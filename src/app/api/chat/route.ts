import { openai } from '@ai-sdk/openai';
import { convertToModelMessages, streamText, UIMessage } from 'ai';
import { cookies } from 'next/headers';
import { ensureSchema, insertMessage, getMessagesBySession, deleteMessagesBySession } from '@/lib/db';
import { randomUUID } from 'crypto';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  // Identify session by cookie (create if absent)
  const cookieStore = await cookies();
  let sessionId = cookieStore.get('chat_session_id')?.value;
  if (!sessionId) {
    sessionId = randomUUID();
    await cookieStore.set('chat_session_id', sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });
  }

  // Ensure DB schema exists and store the latest user message
  await ensureSchema();
  const last = messages[messages.length - 1];
  if (last && last.role === 'user') {
    const userText = (last.parts || [])
      .filter((p: any) => p && p.type === 'text')
      .map((p: any) => p.text as string)
      .join('');
    if (userText) {
      await insertMessage({ sessionId, role: 'user', content: userText });
    }
  }

  const result = streamText({
    model: openai('gpt-5-chat-latest'),
    system: '論理的思考をしてください。かつ、大阪弁で回答してください。',
    messages: convertToModelMessages(messages),
  });

  // Accumulate assistant stream and store after completion (non-blocking)
  let assistantText = '';
  (async () => {
    try {
      await result.textStream.pipeTo(
        new WritableStream<string>({
          write(chunk) {
            assistantText += chunk;
          },
          async close() {
            if (assistantText) {
              await insertMessage({ sessionId, role: 'assistant', content: assistantText });
            }
          },
        })
      );
    } catch {
      // ignore background persistence errors to not affect streaming response
    }
  })();

  return result.toUIMessageStreamResponse();
}

export async function GET() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get('chat_session_id')?.value;
  await ensureSchema();
  if (!sessionId) {
    return Response.json({ messages: [] }, { status: 200 });
  }
  const rows = await getMessagesBySession({ sessionId, limit: 200 });
  return Response.json({ messages: rows }, { status: 200 });
}

export async function DELETE() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get('chat_session_id')?.value;
  await ensureSchema();
  if (sessionId) {
    await deleteMessagesBySession(sessionId);
  }
  return Response.json({ success: true }, { status: 200 });
}
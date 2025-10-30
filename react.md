## AI SDK × React 入門ガイド（やさしい説明）

新卒エンジニア向けに、難しい言葉をできるだけ使わずに「チャット UI が少しずつ文字を出しながら応答するしくみ（ストリーミング）」を理解・再現できるようにまとめました。

### このガイドでできること
- **同じ体験を再現**: 既存の UI が使う `messages`/`status`/`sendMessage` という形はそのままに、軽い自作実装で動かす方法が分かります。
- **実装の全体像が分かる**: フロントエンドとサーバの役割、データの流れをシンプルに理解できます。
- **最低限のコードを読める**: 動く最小サンプル（クライアント/サーバ）を確認できます。

---

### 用語の意味（用語集）
- **messages**: 画面に出す会話の履歴。ユーザーやアシスタントの発言を順番に並べた配列です。
- **status**: いま送受信中かどうかの状態。`ready`（待機中）か `streaming`（受信中）。
- **sendMessage({ text })**: ユーザーの入力テキストを送る関数。サーバにリクエストし、返ってきたテキストを受け取ります。
- **ストリーミング**: 返事を一気に全部ではなく、少しずつ（チャンク）受け取って、その都度画面に反映すること。
- **ReadableStream**: 「少しずつ届くデータ」を読み取るためのブラウザ標準の仕組み。
- **Chunk（チャンク）/ SSE**: チャンクは小分けのデータ。SSE はサーバから継続してイベントを流す仕組み。どちらも「少しずつ表示したい」という目的は同じです。

---

### まずは触ってみる（3ステップ）
1. 起動する
   ```bash
   pnpm dev
   # or: npm run dev
   ```
2. ブラウザで確認する
   - `http://localhost:3000` にアクセス
   - 入力して送信 → 返事が少しずつ表示されれば成功
3. ネットワークを見てみる（任意）
   ```bash
   curl -v -N -H 'Content-Type: application/json' \
     -d '{"messages":[{"role":"user","content":[{"type":"text","text":"こんにちは"}]}]}' \
     http://localhost:3000/api/chat
   ```

---

### 全体の流れ（データフロー）
- **クライアント**: フォーム送信 → `sendMessage({ text })` → `fetch` で `/api/chat` に POST → 返ってくるストリームを少しずつ読み、`messages` を更新
- **サーバ**: `POST /api/chat` を受け取る → モデルを呼び出す or 用意した文字列を小分けに返す → クライアントが順次描画

ポイントは「サーバが小分けで返す」「クライアントは届くたびに画面を更新する」の2つだけです。

---

## 実装の考え方（最小構成）

### クライアント側: `useChat` と同等の最小フック
- やることは3つだけです。
  - `messages` と `status` を React の状態として持つ
  - `sendMessage` でユーザー入力をまず `messages` に反映（すぐ見えるようにする）
  - サーバのストリームを読み、アシスタントのメッセージに追記していく

```ts
import { useCallback, useMemo, useRef, useState } from "react";

type TextPart = { type: "text"; text: string };
type UIMessage = { id: string; role: "user" | "assistant"; parts: TextPart[] };

export function useMinimalChat(api: string = "/api/chat-minimal") {
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [status, setStatus] = useState<"ready" | "streaming">("ready");
  const nextIdRef = useRef(0);

  const sendMessage = useCallback(async (opts: { text: string }) => {
    const id = `m_${nextIdRef.current++}`;
    const userMsg: UIMessage = { id, role: "user", parts: [{ type: "text", text: opts.text }] };
    setMessages(prev => [...prev, userMsg]);

    setStatus("streaming");
    const res = await fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [...messages, userMsg] }),
    });

    const reader = res.body?.getReader();
    if (!reader) { setStatus("ready"); return; }

    const assistantId = `a_${nextIdRef.current++}`;
    let assistantText = "";
    setMessages(prev => [...prev, { id: assistantId, role: "assistant", parts: [{ type: "text", text: "" }] }]);

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      assistantText += decoder.decode(value, { stream: true });
      setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, parts: [{ type: "text", text: assistantText }] } : m));
    }
    setStatus("ready");
  }, [api, messages]);

  return useMemo(() => ({ messages, sendMessage, status }), [messages, sendMessage, status]);
}
```

### サーバ側: 小分けで返すだけ（Next.js Route の例）
- ここでは分かりやすさのため、固定メッセージを「単語ごと」に分割して返しています。
- 本番ではここで各種モデル（例: OpenAI）を呼び、届いたトークンをそのまま中継すると同じ構造で動きます。

```ts
export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages } = await req.json();
  const last = messages?.at(-1)?.parts?.[0]?.text ?? "";
  const reply = `まいど！最小互換レイヤの例やで。\n\nあなた: ${last}\n\nわて: こうしてチャンクで返すんや。`;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const chunks = reply.split(/(\s+)/);
      let i = 0;
      const timer = setInterval(() => {
        if (i >= chunks.length) { clearInterval(timer); controller.close(); return; }
        controller.enqueue(encoder.encode(chunks[i++]));
      }, 40);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
```

### 既存 UI を差し替えるイメージ
```tsx
// before
// const { messages, sendMessage, status } = useChat({ transport: new DefaultChatTransport({ api: "/api/chat" }) });

// after
// const { messages, sendMessage, status } = useMinimalChat("/api/chat-minimal");
```

---

## よくあるつまづきと対策
- **文字化けする**: `TextDecoder` を `{ stream: true }` で使うと、途中のマルチバイト文字が壊れにくくなります。
- **Markdown を表示したい**: XSS 対策が必要です。信頼できない HTML は挿入しない設定にしてください。
- **失敗時の扱い**: ネットワークエラーや中断時は `status` を `ready` に戻し、再送できるようにします。

---

## このリポジトリで見る場所
- `src/app/page.tsx`: フロント側のフック利用（`messages`/`status`/`sendMessage`）。
- `src/app/api/chat/route.ts`: サーバ側のストリーミング応答。
- `package.json`: 使っているパッケージ（`ai`, `@ai-sdk/react`, `@ai-sdk/openai` など）。

---

## まとめ
- **UI の契約**（`messages`/`status`/`sendMessage`）を守れば、SDK に強く依存せずとも同じ体験を作れます。
- **サーバは小分けで返すだけ**。`ReadableStream` で文字列を分割して返せば、クライアントは少しずつ描画できます（SSE でも可）。
- **本番**では、各種モデルのストリーム出力をサーバで受け取り、そのまま中継するのが移植しやすく、安全です。

---

## このプロダクトの AI SDK × React フロー（実際の構成）

### フロー図（mermaid）
```mermaid
sequenceDiagram
    actor User as ユーザー
    participant UI as Page.tsx（useChat UI）
    participant Transport as DefaultChatTransport
    participant API as /api/chat（route.ts）
    participant Model as OpenAI(gpt-5-chat-latest)

    User->>UI: 入力して送信
    UI->>Transport: sendMessage({ text })
    Transport->>API: POST /api/chat（messages を送信）
    API->>Model: streamText(model, system, messages)
    Model-->>API: トークンをストリーミングで返す
    API-->>Transport: UIMessageStreamResponse（ストリーム）
    Transport-->>UI: messages のアシスタント部分を増分更新
    UI-->>User: 返答を少しずつ描画（Markdown 対応）
```

### どこで何をしているか（コード抜粋）

- UI は `useChat`＋`DefaultChatTransport` で `/api/chat` に接続（`src/app/page.tsx`）
```tsx
const { messages, sendMessage, status } = useChat({
  transport: new DefaultChatTransport({
    api: "/api/chat",
  }),
});
```

- 送信処理と `status` による入力制御（`ready` のときだけ送信可）
```tsx
onSubmit={(e) => {
  e.preventDefault();
  if (input.trim()) {
    sendMessage({ text: input });
    setInput("");
  }
}}

<Textarea
  value={input}
  onChange={(e) => setInput(e.target.value)}
  disabled={status !== "ready"}
  placeholder="なんでも書いてや〜"
  rows={2}
/>
```

- ストリーム受信テキストの描画（アシスタント側は Markdown）
```tsx
{message.parts.map((part, index) => {
  if (part.type !== "text") return null;
  if (isUser) {
    return <span key={index}>{part.text}</span>;
  }
  return (
    <div key={index} className="whitespace-pre-wrap break-words space-y-2">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
        {part.text}
      </ReactMarkdown>
    </div>
  );
})}
```

- 自動スクロール（新しいメッセージで末尾へ）
```tsx
useEffect(() => {
  if (bottomRef.current) {
    bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
  }
}, [messages.length]);
```

- API ルートは OpenAI の `gpt-5-chat-latest` を `streamText` でストリーミング返却（`src/app/api/chat/route.ts`）
```ts
const result = streamText({
  model: openai('gpt-5-chat-latest'),
  system: '論理的思考をしてください。かつ、大阪弁で回答してください。',
  messages: convertToModelMessages(messages),
});

return result.toUIMessageStreamResponse();
```

### 主要ポイント（要約）
- 入力送信で `sendMessage` が呼ばれ、`DefaultChatTransport` 経由で `/api/chat` に POST。
- サーバは `streamText` がモデルからトークンを受け取り、UI 互換のストリームで返却。
- クライアントは届くたびに `messages` のアシスタント発話を更新し、UI は段階的に描画。
- `status` が `ready` 以外の間は入力/送信を無効化してユーザー体験を守る。
- 表示は Markdown 対応（`remark-gfm`, `remark-breaks`）。

（依存関係の例: `@ai-sdk/react`, `ai`, `@ai-sdk/openai` は `package.json` を参照）
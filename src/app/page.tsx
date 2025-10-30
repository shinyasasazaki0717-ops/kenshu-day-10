"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export default function Page() {
  const [initialMessages, setInitialMessages] = useState<UIMessage[] | null>(null);
  const [resetCounter, setResetCounter] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/chat', { method: 'GET' });
        const data = await res.json();
        // JSON英語ログ要約: 履歴を取得しました
        const mapped: UIMessage[] = (data.messages || []).map((m: any, idx: number) => ({
          id: `hist-${idx}`,
          role: m.role,
          parts: [{ type: 'text', text: m.content }],
        }));
        if (!cancelled) setInitialMessages(mapped);
      } catch {
        if (!cancelled) setInitialMessages([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resetCounter]);

  async function handleClearHistory() {
    await fetch('/api/chat', { method: 'DELETE' });
    // 日本語要約: 履歴を削除しました
    setResetCounter((x) => x + 1);
  }

  if (initialMessages === null) {
    return (
      <div className="mx-auto max-w-3xl w-full px-4 py-6">
        <Card className="min-h-[70vh] flex items-center justify-center">
          <CardContent>読み込み中…</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <ChatInner key={resetCounter} initialMessages={initialMessages} onClear={handleClearHistory} />
  );
}

function ChatInner({ initialMessages, onClear }: { initialMessages: UIMessage[]; onClear: () => void; }) {
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    initialMessages,
  });
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length]);

  return (
    <div className="mx-auto max-w-3xl w-full px-4 py-6">
      <Card className="min-h-[70vh] flex flex-col">
        <CardHeader className="border-b">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>まいど！なんでも聞いてや！</CardTitle>
              <CardDescription>遠慮せんと、思ったことそのまま打ってみ。ほな、こっちでええ感じに返すわ〜</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">関西弁モード</Badge>
              <Button variant="outline" onClick={onClear}>履歴クリア</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="py-4 flex-1 flex flex-col">
          <ScrollArea className="flex-1">
            <div ref={scrollRef} className="space-y-4 px-1 py-1">
              {messages.map((message) => {
                const isUser = message.role === "user";
                return (
                  <div
                    key={message.id}
                    className={
                      isUser
                        ? "flex items-end justify-end gap-2"
                        : "flex items-end justify-start gap-2"
                    }
                  >
                    {!isUser && (
                      <Avatar className="size-8">
                        <AvatarFallback>わ</AvatarFallback>
                      </Avatar>
                    )}
                    <div className="grid gap-1 max-w-[80%]">
                      <div
                        className={
                          isUser
                            ? "self-end text-[10px] text-muted-foreground"
                            : "self-start text-[10px] text-muted-foreground"
                        }
                      >
                        {isUser ? "あんさん（ユーザー）" : "わて（AI）"}
                      </div>
                      <div
                        className={
                          isUser
                            ? "bg-secondary text-secondary-foreground rounded-2xl rounded-br-sm px-3 py-2 shadow-sm"
                            : "bg-primary text-primary-foreground rounded-2xl rounded-bl-sm px-3 py-2 shadow-sm"
                        }
                      >
                        {message.parts.map((part, index) => {
                          if (part.type !== "text") return null;
                          if (isUser) {
                            return (
                              <span key={index} className="whitespace-pre-wrap break-words">
                                {part.text}
                              </span>
                            );
                          }
                          return (
                            <div key={index} className="whitespace-pre-wrap break-words space-y-2">
                              <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
                                {part.text}
                              </ReactMarkdown>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    {isUser && (
                      <Avatar className="size-8">
                        <AvatarFallback>あ</AvatarFallback>
                      </Avatar>
                    )}
                  </div>
                );
              })}
              {messages.length === 0 && (
                <div className="text-center text-sm text-muted-foreground py-12">
                  まずは「今日の晩めし何がええ？」とか聞いてみぃや。まいど〜
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </ScrollArea>

          <form
            className="mt-3 flex items-end gap-2 sticky bottom-0 bg-background/60 backdrop-blur supports-[backdrop-filter]:bg-background/40 pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (input.trim()) {
                sendMessage({ text: input });
                setInput("");
              }
            }}
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={status !== "ready"}
              placeholder="なんでも書いてや〜"
              rows={2}
            />
            <Button type="submit" disabled={status !== "ready"} className="self-stretch">
              送信やで
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
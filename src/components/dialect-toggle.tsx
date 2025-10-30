"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"

type Dialect = "kansai" | "standard" | "polite"

export function DialectToggle() {
  const [current, setCurrent] = React.useState<Dialect>("kansai")
  const [loading, setLoading] = React.useState<boolean>(false)

  React.useEffect(() => {
    let aborted = false
    ;(async () => {
      try {
        const res = await fetch("/api/chat/settings", { method: "GET" })
        const data = await res.json()
        if (!aborted && data?.dialect) setCurrent(data.dialect as Dialect)
        // 日本語要約: 現在の方言設定を取得しました
      } catch {
        // ignore
      }
    })()
    return () => {
      aborted = true
    }
  }, [])

  async function applyDialect(next: Dialect) {
    if (loading) return
    setLoading(true)
    try {
      const res = await fetch("/api/chat/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dialect: next }),
      })
      if (!res.ok) throw new Error("failed")
      setCurrent(next)
      toast.success("方言モードを変更しました")
    } catch {
      toast.error("方言モードの変更に失敗しました")
    } finally {
      setLoading(false)
    }
  }

  const labelMap: Record<Dialect, string> = {
    kansai: "関西弁",
    standard: "標準語",
    polite: "ていねい",
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={loading}>
          {labelMap[current]}モード
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => applyDialect("kansai")}>関西弁</DropdownMenuItem>
        <DropdownMenuItem onClick={() => applyDialect("standard")}>標準語</DropdownMenuItem>
        <DropdownMenuItem onClick={() => applyDialect("polite")}>ていねい（敬語）</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}



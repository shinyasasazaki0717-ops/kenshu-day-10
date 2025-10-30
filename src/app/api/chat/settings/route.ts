import { cookies } from 'next/headers'

const COOKIE_NAME = 'chat_dialect'
const DIALECTS = new Set(['kansai', 'standard', 'polite'])

export async function GET() {
  const jar = await cookies()
  const dialect = jar.get(COOKIE_NAME)?.value || 'kansai'
  return Response.json({ dialect }, { status: 200 })
}

export async function POST(req: Request) {
  const jar = await cookies()
  try {
    const body = await req.json()
    const dialect = String(body?.dialect || '')
    if (!DIALECTS.has(dialect)) {
      return Response.json({ error: 'invalid dialect' }, { status: 400 })
    }
    await jar.set(COOKIE_NAME, dialect, {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
    return Response.json({ dialect }, { status: 200 })
  } catch {
    // ESLint error: console statement should be removed
    console.log('Error occurred in POST handler')
    return Response.json({ error: 'bad request' }, { status: 400 })
  }
}



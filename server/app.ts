import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APIError } from '@anthropic-ai/sdk'
import { z } from 'zod'
import type { Contact } from '../shared/types.ts'
import type { AddressProvider } from './addresses.ts'
import type { Drafter } from './drafter.ts'
import { listDivisions, matchElectorate } from './electorates.ts'
import { createLimiter } from './limits.ts'
import { representativesFor, type RosterStore } from './members.ts'
import { ServiceError } from './service-error.ts'

export interface AppOptions {
  addresses: AddressProvider | null
  roster: Pick<RosterStore, 'current'>
  contacts: Contact[]
  /** null until an AI key is set up. */
  drafter: Drafter | null
  limits?: Partial<Limits>
  /** Use the visitor address our own proxy reports, not the proxy's. */
  behindProxy?: boolean
  /** Folder with the built web app. Leave out to serve only the API. */
  webRoot?: URL
}

export interface Limits {
  draftsPerVisitor: number
  draftsPerDay: number
  searchesPerVisitor: number
}

const DEFAULT_LIMITS: Limits = { draftsPerVisitor: 40, draftsPerDay: 1000, searchesPerVisitor: 300 }
const VISITOR_WINDOW_MS = 10 * 60_000
const DAY_MS = 24 * 60 * 60_000
const MOST_BODY_BYTES = 20_000

/** An answer other than 200 that the web app knows how to explain. */
class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const searchSchema = z.object({ query: z.string().trim().min(3).max(200) })
const locateSchema = z.object({ id: z.string().min(1).max(80) })

const draftSchema = z.object({
  memberPhid: z.string().min(1).max(20),
  concern: z.string().trim().min(1).max(5000),
  ask: z.string().trim().max(1000),
})

type Handler = (request: IncomingMessage, url: URL) => Promise<unknown>

export function createApp(options: AppOptions): Server {
  const { addresses, roster, contacts, drafter } = options
  const limits = { ...DEFAULT_LIMITS, ...options.limits }
  const visitorDrafts = createLimiter(limits.draftsPerVisitor, VISITOR_WINDOW_MS)
  const visitorSearches = createLimiter(limits.searchesPerVisitor, VISITOR_WINDOW_MS)
  const allDrafts = createLimiter(limits.draftsPerDay, DAY_MS)

  /** Both lookups cost money with the hosted service, so they share a limit. */
  const countLookup = (request: IncomingMessage) => {
    if (!visitorSearches.take(visitor(request))) throw new HttpError(429, 'Too many searches for now')
  }

  /** Our proxy appends the address it saw, so only the last entry can be trusted. */
  const visitor = (request: IncomingMessage): string => {
    const forwarded = options.behindProxy ? String(request.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : ''
    return forwarded || (request.socket.remoteAddress ?? 'unknown')
  }

  // Personal details only ever arrive in POST bodies, because URLs end up in access logs.
  const routes: Record<string, Handler> = {
    'POST /api/addresses/search': async (request) => {
      const { query } = await readBody(request, searchSchema)
      countLookup(request)
      return { suggestions: await askAddressService(addresses, (service) => service.search(query)) }
    },
    'POST /api/addresses/locate': async (request) => {
      const { id } = await readBody(request, locateSchema)
      countLookup(request)
      const located = await askAddressService(addresses, (service) => service.locate(id))
      if (!located) return { label: null, match: { kind: 'unknown' } }
      const { label, latitude, longitude, precision } = located
      return { label, match: matchElectorate(latitude, longitude, precision) }
    },
    'POST /api/draft': async (request) => {
      const { memberPhid, concern, ask } = await readBody(request, draftSchema)
      const member = roster.current().members.find((m) => m.phid === memberPhid)
      if (!member) throw new HttpError(404, 'No such member')
      if (!drafter) throw new HttpError(503, 'Drafting is not set up')
      if (!visitorDrafts.take(visitor(request)) || !allDrafts.take('everyone')) throw new HttpError(429, 'Too many drafts for now')
      const { chamber, division, state } = member
      try {
        return await drafter({ recipient: { chamber, division, state }, concern, ask })
      } catch (error) {
        throw new HttpError(503, `Drafting failed: ${reason(error)}`)
      }
    },
    'GET /api/divisions': async () => ({ divisions: listDivisions() }),
    'GET /api/representatives': async (_request, url) => {
      const found = representativesFor(url.searchParams.get('division') ?? '', roster.current(), contacts)
      if (!found) throw new HttpError(404, 'No such division')
      return found
    },
  }

  return createServer(async (request, response) => {
    const url = URL.parse(request.url ?? '/', 'http://localhost')
    if (!url) return sendJson(response, 400, { error: 'Not a valid address' })
    if (options.webRoot && request.method === 'GET' && !url.pathname.startsWith('/api/')) {
      return serveFile(options.webRoot, url.pathname, response)
    }
    let status = 200
    let body: unknown
    try {
      const handler = routes[`${request.method} ${url.pathname}`]
      if (!handler) throw new HttpError(404, 'Not found')
      body = await handler(request, url)
    } catch (error) {
      status = error instanceof HttpError ? error.status : 500
      body = { error: error instanceof HttpError ? error.message : 'Something went wrong' }
      if (status >= 500) logFailure(url.pathname, error)
    }
    sendJson(response, status, body)
  })
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { ...SAFE_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

const SAFE_HEADERS = {
  'content-security-policy': "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
}

async function serveFile(webRoot: URL, path: string, response: ServerResponse): Promise<void> {
  try {
    const root = fileURLToPath(webRoot)
    const file = resolve(root, `.${decodeURIComponent(path === '/' ? '/index.html' : path)}`)
    const type = CONTENT_TYPES[extname(file)]
    if (!type || relative(root, file).startsWith('..')) throw new Error('Not a file we serve')
    const contents = await readFile(file)
    // Built files other than the page have a hash in their name, so they never change.
    const caching = type.startsWith('text/html') ? 'no-cache' : 'public, max-age=31536000, immutable'
    response.writeHead(200, { ...SAFE_HEADERS, 'content-type': type, 'cache-control': caching }).end(contents)
  } catch {
    response.writeHead(404, { ...SAFE_HEADERS, 'content-type': 'text/plain; charset=utf-8' }).end('Not found')
  }
}

async function askAddressService<T>(service: AddressProvider | null, ask: (service: AddressProvider) => Promise<T>): Promise<T> {
  if (!service) throw new HttpError(503, 'Address lookup is not set up')
  try {
    return await ask(service)
  } catch (error) {
    throw new HttpError(503, `Address lookup failed: ${reason(error)}`)
  }
}

async function readBody<T>(request: IncomingMessage, schema: z.ZodType<T>): Promise<T> {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Send JSON')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    // Keep reading so the answer can be delivered, but stop keeping it.
    if (size <= MOST_BODY_BYTES) chunks.push(chunk)
    if (size > 50 * MOST_BODY_BYTES) request.destroy()
  }
  if (size > MOST_BODY_BYTES) throw new HttpError(413, 'Too much text')
  let json: unknown
  try {
    json = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'Not valid JSON')
  }
  const parsed = schema.safeParse(json)
  if (!parsed.success) throw new HttpError(400, 'Missing or invalid details')
  return parsed.data
}

/** Other people's errors can quote the data they were given, so only our own messages are repeated. */
function reason(error: unknown): string {
  if (error instanceof ServiceError || error instanceof HttpError) return error.message
  if (error instanceof z.ZodError) return 'unexpected response format'
  if (error instanceof APIError) return `${error.name} ${error.status ?? ''}`.trim()
  return error instanceof Error ? `${error.name} ${codeOf(error)}`.trim() : 'unknown error'
}

/** Node's own code for what went wrong, such as ECONNREFUSED, if it's safely one of those. */
function codeOf(error: Error): string {
  const code = (error as NodeJS.ErrnoException).code ?? (error.cause as NodeJS.ErrnoException | undefined)?.code
  return typeof code === 'string' && /^[A-Z][A-Z_]+$/.test(code) ? code : ''
}

function logFailure(path: string, error: unknown): void {
  console.error(`${path}: ${reason(error)}`)
}

import { createServer, type IncomingMessage, type Server } from 'node:http'
import { z } from 'zod'
import type { Contact } from '../shared/types.ts'
import type { AddressProvider } from './addresses.ts'
import type { Drafter } from './drafter.ts'
import { listDivisions, matchElectorate } from './electorates.ts'
import { representativesFor, type RosterStore } from './members.ts'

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

type Handler = (request: IncomingMessage, url: URL) => Promise<unknown>

export function createApp({ addresses, roster, contacts }: AppOptions): Server {
  // Personal details only ever arrive in POST bodies, because URLs end up in access logs.
  const routes: Record<string, Handler> = {
    'POST /api/addresses/search': async (request) => {
      const { query } = await readBody(request, searchSchema)
      return { suggestions: await askAddressService(addresses, (service) => service.search(query)) }
    },
    'POST /api/addresses/locate': async (request) => {
      const { id } = await readBody(request, locateSchema)
      const located = await askAddressService(addresses, (service) => service.locate(id))
      if (!located) return { label: null, match: { kind: 'unknown' } }
      const { label, latitude, longitude, precision } = located
      return { label, match: matchElectorate(latitude, longitude, precision) }
    },
    'GET /api/divisions': async () => ({ divisions: listDivisions() }),
    'GET /api/representatives': async (_request, url) => {
      const found = representativesFor(url.searchParams.get('division') ?? '', roster.current(), contacts)
      if (!found) throw new HttpError(404, 'No such division')
      return found
    },
  }

  return createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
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
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    response.end(JSON.stringify(body))
  })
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
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    // Keep reading so the answer can be delivered, but stop keeping it.
    if (size <= MOST_BODY_BYTES) chunks.push(chunk)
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

/** Schema errors can quote the data they were given, so only say what kind they are. */
function reason(error: unknown): string {
  if (error instanceof z.ZodError) return 'unexpected response format'
  return error instanceof Error ? error.message : 'unknown error'
}

function logFailure(path: string, error: unknown): void {
  console.error(`${path}: ${reason(error)}`)
}

import { createServer, type Server } from 'node:http'
import type { Contact } from '../shared/types.ts'
import type { AddressProvider } from './addresses.ts'
import type { RosterStore } from './members.ts'

export interface AppOptions {
  addresses: AddressProvider | null
  roster: Pick<RosterStore, 'current'>
  contacts: Contact[]
  /** Folder with the built web app. Leave out to serve only the API. */
  webRoot?: URL
}

export function createApp(_options: AppOptions): Server {
  return createServer((_request, response) => response.writeHead(501).end('{}'))
}

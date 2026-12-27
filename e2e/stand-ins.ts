/**
 * Stands in for the two outside services, answering in the formats they document:
 * an Addressr server and the Claude API. The addresses and their coordinates are
 * real public buildings. Boundaries, members and contacts are the app's own data.
 */
import { createServer } from 'node:http'

const ADDRESSES = [
  { pid: 'GATAS_TOWN_HALL', sla: '50 MACQUARIE ST, HOBART TAS 7000', latitude: -42.8826, longitude: 147.3307, feature: 'PROPERTY CENTROID' },
  { pid: 'GANSW_TOWN_HALL', sla: '483 GEORGE ST, SYDNEY NSW 2000', latitude: -33.8732, longitude: 151.2069, feature: 'PROPERTY CENTROID' },
  { pid: 'GANT_STREET_ONLY', sla: '1 STUART HWY, ALICE SPRINGS NT 0870', latitude: -23.698, longitude: 133.8807, feature: 'STREET LOCALITY' },
]

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  const reply = (body: unknown) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body))

  if (url.pathname === '/health') return reply({})
  if (url.pathname === '/addresses') {
    const query = (url.searchParams.get('q') ?? '').toUpperCase()
    return reply(ADDRESSES.filter((a) => a.sla.startsWith(query)).map(({ pid, sla }) => ({ pid, sla, score: 1 })))
  }
  const address = ADDRESSES.find((a) => url.pathname === `/addresses/${a.pid}`)
  if (address) {
    const { pid, sla, latitude, longitude, feature } = address
    return reply({ pid, sla, geocoding: { geocodes: [{ default: true, latitude, longitude, type: { name: feature } }] } })
  }
  if (url.pathname === '/v1/messages') {
    let body = ''
    for await (const chunk of request) body += chunk
    const { messages } = JSON.parse(body)
    const threat = messages[0].content.includes('you will regret it')
    const draft = threat
      ? { outcome: 'blocked', subject: '', body: '' }
      : { outcome: 'draft', subject: 'Weekend buses & shift workers', body: 'Our weekend bus stopped in March.\n\nPlease tell me what you will do about it.' }
    return reply({
      id: 'msg_1', type: 'message', role: 'assistant', model: 'stand-in', stop_reason: 'end_turn', stop_sequence: null,
      content: [{ type: 'text', text: JSON.stringify(draft) }], usage: { input_tokens: 1, output_tokens: 1 },
    })
  }
  response.writeHead(404).end('{}')
}).listen(4801, '127.0.0.1')

import config from '@payload-config'
import { getPayload } from 'payload'

import { authorizedCron } from '@/lib/cron-auth'
import { runInstagramSync } from '@/lib/instagram-sync'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request): Promise<Response> {
  if (!authorizedCron(request)) return new Response('Unauthorized', { status: 401 })
  const payload = await getPayload({ config })
  try { return Response.json(await runInstagramSync(payload), { headers: { 'Cache-Control': 'no-store' } }) }
  catch (error) {
    payload.logger.error({ err: error, msg: 'Scheduled Instagram sync failed' })
    return Response.json({ error: 'Instagram sync failed' }, { status: 502 })
  }
}

// Bright Data delivers a POST when the collection finishes. Download the trusted
// snapshot instead of importing the webhook body; this also handles split deliveries.
export async function POST(request: Request): Promise<Response> {
  if (!authorizedCron(request)) return new Response('Unauthorized', { status: 401 })
  const snapshotId = request.headers.get('dca-collection-id')
  if (!snapshotId || !/^[a-zA-Z0-9_-]{1,200}$/.test(snapshotId)) {
    return Response.json({ error: 'Missing or invalid snapshot ID' }, { status: 400 })
  }
  const payload = await getPayload({ config })
  try {
    const result = await runInstagramSync(payload, false, snapshotId)
    // Ask Bright Data to retry if delivery arrives before the snapshot is ready.
    return Response.json(result, { status: result.state === 'running' ? 503 : 200 })
  } catch (error) {
    payload.logger.error({ err: error, msg: 'Instagram webhook import failed' })
    return Response.json({ error: 'Instagram import failed' }, { status: 502 })
  }
}

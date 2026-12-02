// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPayload: vi.fn(),
  probeFeed: vi.fn(),
  runInstagramSync: vi.fn(),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: mocks.getPayload }))
vi.mock('@/lib/availability', () => ({ probeFeed: mocks.probeFeed }))
vi.mock('@/lib/instagram-sync', () => ({ runInstagramSync: mocks.runInstagramSync }))

import { GET } from '../../src/app/api/internal/calendar-check/route'
import { POST } from '../../src/app/api/internal/instagram-sync/route'

const secret = 'a'.repeat(32)
function request(snapshotId?: string) {
  return new Request('https://example.com/api/internal/instagram-sync', {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}`, ...(snapshotId ? { 'dca-collection-id': snapshotId } : {}) },
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('CRON_SECRET', secret)
  vi.stubEnv('RESEND_API_KEY', 'test')
  vi.stubEnv('EMAIL_FROM', 'test@example.com')
  vi.stubEnv('SUPPORT_EMAIL', 'support@example.com')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

function calendarPayload(existing?: Record<string, unknown>) {
  const payload = {
    find: vi.fn().mockResolvedValueOnce({ docs: [{ id: 1, name: 'Apartment', ical: { airbnb: 'https://example.com/feed' } }] })
      .mockResolvedValueOnce({ docs: existing ? [existing] : [] }),
    findGlobal: vi.fn().mockResolvedValue({}),
    create: vi.fn(),
    update: vi.fn(),
    sendEmail: vi.fn(),
  }
  mocks.getPayload.mockResolvedValue(payload)
  return payload
}

describe('daily calendar monitoring', () => {
  it('retries a transient failure without sending an alert', async () => {
    vi.useFakeTimers()
    const payload = calendarPayload()
    mocks.probeFeed.mockRejectedValueOnce(new Error('temporary')).mockResolvedValueOnce(undefined)
    const pending = GET(request())
    await vi.runAllTimersAsync()
    const response = await pending
    expect(await response.json()).toMatchObject({ failures: 0, alertsSent: 0 })
    expect(mocks.probeFeed).toHaveBeenCalledTimes(2)
    expect(payload.sendEmail).not.toHaveBeenCalled()
  })

  it('warns on the first daily failure after retrying', async () => {
    vi.useFakeTimers()
    const payload = calendarPayload()
    mocks.probeFeed.mockRejectedValue(new Error('offline'))
    const pending = GET(request())
    await vi.runAllTimersAsync()
    expect(await (await pending).json()).toMatchObject({ failures: 1, alertsSent: 1 })
    expect(payload.sendEmail).toHaveBeenCalledTimes(1)
    expect(payload.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ consecutiveFailures: 1, alertedAt: expect.any(String) }) }))
  })

  it('does not repeat an existing alert and sends recovery when healthy', async () => {
    vi.useFakeTimers()
    const existing = { id: 2, consecutiveFailures: 1, alertedAt: '2026-12-01T05:07:00Z' }
    const offline = calendarPayload(existing)
    mocks.probeFeed.mockRejectedValue(new Error('offline'))
    const pending = GET(request())
    await vi.runAllTimersAsync()
    await pending
    expect(offline.sendEmail).not.toHaveBeenCalled()
    const recovered = calendarPayload(existing)
    mocks.probeFeed.mockResolvedValue(undefined)
    expect(await (await GET(request())).json()).toMatchObject({ recoveriesSent: 1 })
    expect(recovered.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ consecutiveFailures: 0, alertedAt: undefined }) }))
  })
})

describe('Instagram completion webhook', () => {
  it('rejects unauthorized requests and missing snapshot IDs before accessing the database', async () => {
    expect((await POST(new Request('https://example.com', { method: 'POST' }))).status).toBe(401)
    expect((await POST(request())).status).toBe(400)
    expect(mocks.getPayload).not.toHaveBeenCalled()
  })

  it('imports only the notified snapshot and asks for retry if still running', async () => {
    const payload = { logger: { error: vi.fn() } }
    mocks.getPayload.mockResolvedValue(payload)
    mocks.runInstagramSync.mockResolvedValueOnce({ state: 'running' }).mockResolvedValueOnce({ state: 'imported', imported: 1 })
    expect((await POST(request('snap_123'))).status).toBe(503)
    expect(await (await POST(request('snap_123'))).json()).toEqual({ state: 'imported', imported: 1 })
    expect(mocks.runInstagramSync).toHaveBeenCalledWith(payload, false, 'snap_123')
  })
})
